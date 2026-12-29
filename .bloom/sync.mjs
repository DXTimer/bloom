import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const pin = '.bloom/upstream.json'
const project = 'stablyai/orca'
const [mode = 'check', requested, ...extra] = process.argv.slice(2)
const run = (program, args, options = {}) =>
  execFileSync(program, args, {
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
    ...options
  }).trimEnd()
const git = (...args) => run('git', args)
const files = (base, tip) =>
  new Set(git('diff', '--no-renames', '--name-only', '-z', base, tip).split('\0').filter(Boolean))

function version(tag) {
  if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag)) {
    throw new Error('Expected a stable vX.Y.Z tag')
  }
  return tag.slice(1).split('.').map(Number)
}

function withIndex(tree, callback) {
  const dir = mkdtempSync(join(tmpdir(), 'bloom-index-'))
  const env = { ...process.env, GIT_INDEX_FILE: join(dir, 'index') }
  const index = (...args) => run('git', args, { env })
  try {
    index('read-tree', tree)
    return callback(index, env)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Compare release snapshots without importing Orca's automation into Bloom.
function releaseSnapshot(commit) {
  return withIndex(commit, (index, env) => {
    const paths = git('ls-tree', '-r', '-z', '--name-only', commit, '--', '.github/workflows')
    if (paths) {
      run('git', ['update-index', '--force-remove', '-z', '--stdin'], { env, input: paths })
      index('read-tree', '--prefix=.github/orca-workflows/', `${commit}:.github/workflows`)
    }
    return git('commit-tree', index('write-tree'), '-m', 'Temporary Orca snapshot')
  })
}

function createCandidate(head, tree, tag, commit) {
  withIndex(tree, (index) => {
    const input = `${JSON.stringify({ tag, commit }, null, 2)}\n`
    const blob = run('git', ['hash-object', '-w', '--stdin'], { input })
    index('update-index', '--add', '--cacheinfo', '100644', blob, pin)
    const candidate = git(
      'commit-tree',
      index('write-tree'),
      '-p',
      head,
      '-p',
      commit,
      '-m',
      `Merge Orca ${tag} into Bloom`,
      '-m',
      `Upstream: ${commit}`
    )
    const branch = `sync/orca-${tag}`
    git('update-ref', `refs/heads/${branch}`, candidate, '')
    console.log('Local candidate:', branch, candidate)
  })
}

function main() {
  if (!['check', 'prepare'].includes(mode) || extra.length || (mode === 'prepare' && !requested)) {
    throw new Error('Usage: node .bloom/sync.mjs check [vX.Y.Z] | prepare vX.Y.Z')
  }
  const head = git('rev-parse', 'HEAD')
  const base = JSON.parse(git('show', `${head}:${pin}`))
  const current = version(base.tag)
  if (!/^[a-f0-9]{40}$/.test(base.commit)) {
    throw new Error('Invalid pinned commit')
  }
  git('merge-base', '--is-ancestor', base.commit, head)
  const tag =
    requested ?? run('gh', ['api', `repos/${project}/releases/latest`, '--jq', '.tag_name'])
  const difference = version(tag)
    .map((part, i) => part - current[i])
    .find(Boolean)
  if (difference < 0) {
    throw new Error(`Refusing downgrade from ${base.tag}`)
  }
  const url = `https://github.com/${project}.git`
  const ref = `refs/tags/${tag}`
  const source =
    git('remote').split('\n').includes('upstream') && git('remote', 'get-url', 'upstream') === url
      ? 'upstream'
      : url
  git('fetch', '--no-tags', '--quiet', source, `${ref}:${ref}`)
  const commit = git('rev-parse', `${ref}^{commit}`)
  console.log('Bloom base:', base.tag, base.commit, '\nOrca target:', tag, commit)
  if (tag === base.tag) {
    if (commit !== base.commit) {
      throw new Error('Pinned tag changed upstream')
    }
    console.log('Current. No branch created.')
    return
  }
  if (mode === 'prepare') {
    if (git('branch', '--show-current') !== 'fork/main' || git('status', '--porcelain')) {
      throw new Error('Prepare from a clean fork/main')
    }
    const remote = git('ls-remote', '--exit-code', 'origin', 'refs/heads/fork/main').split(/\s/)[0]
    if (remote !== head) {
      throw new Error('Local fork/main differs from origin')
    }
  }
  const previous = releaseSnapshot(base.commit)
  const next = releaseSnapshot(commit)
  const ours = files(previous, head)
  const theirs = files(previous, next)
  const overlap = [...ours].filter((path) => theirs.has(path))
  console.log('Bloom paths:', ours.size, 'Upstream paths:', theirs.size, 'Overlap:', overlap.length)
  for (const path of overlap) {
    console.log('Review:', path)
  }
  if ([...theirs].some((path) => path.startsWith('.bloom/'))) {
    throw new Error('Upstream changed reserved Bloom paths')
  }
  let tree
  try {
    tree = git('merge-tree', '--write-tree', `--merge-base=${previous}`, head, next)
  } catch (error) {
    if (error.stdout) {
      console.error(error.stdout)
    }
    throw new Error('Merge failed. No candidate created.')
  }
  git('diff', '--exit-code', '--quiet', head, tree, '--', '.github/workflows', '.bloom')
  const retained = files(next, tree)
  const lost = [...ours].filter((path) => !retained.has(path))
  if (lost.length) {
    throw new Error(`Review disappearing Bloom changes: ${lost.join(', ')}`)
  }
  console.log('Clean tree:', tree)
  if (mode === 'prepare') {
    createCandidate(head, tree, tag, commit)
  }
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
