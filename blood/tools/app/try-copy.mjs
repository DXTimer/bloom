// Runs the private copy on Linux the way blood/mac/build.sh lays it out, in a made-up home folder, and lists every
// file it or a program it started changed outside its own folder.
//   node blood/tools/app/try-copy.mjs WORK_DIR PICTURES DESK_TOOLS STRACE
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { call, fill } from '../live/server.mjs'
import { virtualScreen } from './app.mjs'
import { childNamed, openDesk } from './desk.mjs'

const [dir, pictures, tools, strace] = process.argv.slice(2, 6).map((each) => resolve(each))
const repo = resolve(import.meta.dirname, '../../..')
const real = join(dir, 'person')
const root = join(real, 'Applications/OrcaBlood')
rmSync(dir, { recursive: true, force: true })
mkdirSync(pictures, { recursive: true })

// A home folder like that of someone who uses the installed Orca, with a file in each place Orca is known to write.
const theirs = {
  '.claude/settings.json': '{"hooks":{}}\n',
  '.claude.json': '{}\n',
  '.codex/config.toml': 'model = "test"\n',
  '.codex/hooks.json': '{}\n',
  '.codex/auth.json': '{}\n',
  '.gemini/settings.json': '{}\n',
  '.cursor/hooks.json': '{}\n',
  '.config/opencode/opencode.json': '{}\n',
  '.copilot/config.json': '{}\n',
  '.factory/settings.json': '{}\n',
  '.grok/settings.json': '{}\n',
  '.orca/keep': 'theirs\n',
  '.config/orca/orca-data.json': '{}\n',
  'Library/Application Support/orca/orca-data.json': '{}\n',
  '.local/bin/orca': '#!/bin/sh\nexit 0\n',
  '.ssh/config': 'Host example\n',
  '.zshrc': '# theirs\n',
  '.bashrc': '# theirs\n',
  '.gitconfig': '[user]\n\tname = Test\n\temail = test@example.invalid\n'
}
// Pretend agents, so that Orca finds them and installs its hooks for them.
for (const [name, version] of [
  ['claude', '2.1.40 (Claude Code)'],
  ['codex', 'codex-cli 0.98.0']
]) {
  theirs[`.local/bin/${name}`] = `#!/bin/sh\necho '${version}'\n`
}
for (const [name, text] of Object.entries(theirs)) {
  mkdirSync(join(real, name, '..'), { recursive: true })
  writeFileSync(join(real, name), text, { mode: name.includes('/bin/') ? 0o755 : 0o644 })
}
const list = (path) =>
  readdirSync(path, { withFileTypes: true }).flatMap((each) => {
    const at = join(path, each.name)
    if (at === root) {
      return []
    }
    return each.isDirectory()
      ? [`${at}/`, ...list(at)]
      : [
          `${at} ${statSync(at).mtimeMs} ${createHash('sha256').update(readFileSync(at)).digest('hex')}`
        ]
  })
const path = `${real}/.local/bin:/usr/local/bin:/usr/bin:/bin`
mkdirSync(root, { recursive: true })
const before = list(real).join('\n')
execFileSync(
  'bash',
  [
    '-c',
    '. "$1"; own_folders "$2" "$3" "$4"',
    'x',
    join(repo, 'blood/mac/own-folders.sh'),
    root,
    real,
    path
  ],
  { stdio: 'inherit' }
)
execFileSync('cp', ['-al', join(repo, 'node_modules/electron/dist/.'), join(root, 'electron')])
cpSync(join(repo, 'blood/mac/app'), join(root, 'electron/resources/app'), { recursive: true })
writeFileSync(join(root, 'code.txt'), repo)
cpSync(join(repo, 'blood/mac/first-settings.json'), join(root, 'data/orca-data.json'))
cpSync(join(import.meta.dirname, '../live/agent.sh'), join(root, 'agent.sh'))
execFileSync(
  'cc',
  [
    '-O2',
    '-Wall',
    '-Wextra',
    '-D_GNU_SOURCE',
    join(repo, 'blood/mac/start.c'),
    '-o',
    join(root, 'orca-blood')
  ],
  { stdio: 'inherit' }
)

const results = []
const check = (what, ok, seen = '') => {
  results.push(Boolean(ok))
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${seen === '' ? '' : `: ${seen}`}`)
}
const until = async (test, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    const got = await test()
    if (got) {
      return got
    }
  }
  return null
}
const screen = await virtualScreen(`${process.env.HOME}/.cache/orca-blood/sysroot`)
const desk = await openDesk(tools, `${dir}/desk`)
const trace = join(dir, 'trace')
const log = []
// The caller's variables point at the person's folders on purpose: none may get through.
const app = spawn(
  strace,
  [
    '-f',
    '-qq',
    '-s',
    '300',
    '-o',
    trace,
    '-e',
    'trace=openat,open,creat,mkdir,mkdirat,rename,renameat,renameat2,unlink,unlinkat,rmdir,link,linkat,symlink,symlinkat,chmod,fchmodat,truncate,utimensat,bind,connect,execve,chdir',
    join(root, 'orca-blood')
  ],
  {
    cwd: real,
    env: {
      HOME: real,
      CLAUDE_CONFIG_DIR: join(real, '.claude'),
      CODEX_HOME: join(real, '.codex'),
      XDG_CONFIG_HOME: join(real, '.config'),
      ORCA_USER_DATA_PATH: join(real, '.config/orca'),
      ZDOTDIR: real,
      SHELL: '/bin/bash',
      USER: process.env.USER,
      LANG: 'C.UTF-8',
      PATH: path,
      DISPLAY: ':97',
      ORCA_E2E_FOREGROUND: '1',
      LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
      VK_DRIVER_FILES: process.env.VK_DRIVER_FILES,
      FONTCONFIG_FILE: process.env.FONTCONFIG_FILE
    }
  }
)
app.stdout.on('data', (chunk) => log.push(chunk))
app.stderr.on('data', (chunk) => log.push(chunk))
const data = join(root, 'data')
try {
  const program = join(repo, 'blood/out/orca-sidebar')
  check('it starts and opens the sidebar window', await until(() => childNamed(program), 90_000))
  check(
    'it is ready for work',
    await until(() => existsSync(join(data, 'orca-runtime.json')), 30_000)
  )
  await sleep(4000)
  await fill(root, data)
  await sleep(12_000)
  const { repos } = await call(data, 'repo.list')
  check(
    'it takes projects',
    repos.length === 2,
    repos.map(({ displayName }) => displayName).join(', ')
  )
  const terminal = await call(data, 'terminal.create', {
    worktree: `id:${(await call(data, 'worktree.list')).worktrees[0].id}`,
    title: 'Home',
    command: `sh -c 'echo "$HOME" "$PATH" > ${root}/seen.txt; git config user.name >> ${root}/seen.txt'`
  })
  check('a terminal opens', terminal.terminal.handle)
  const seen = await until(
    () =>
      existsSync(join(root, 'seen.txt')) &&
      readFileSync(join(root, 'seen.txt'), 'utf8').includes('Test') &&
      readFileSync(join(root, 'seen.txt'), 'utf8'),
    15_000
  )
  check(
    "terminals have the copy's home",
    seen?.startsWith(`${root}/home ${root}/data/cli/bin:${root}/bin:`),
    seen
  )
  const hooks = join(root, 'home/.claude/settings.json')
  check(
    "Orca's hooks for the agents go into the copy's home",
    await until(() => existsSync(hooks) && readFileSync(hooks, 'utf8').includes('hooks'), 20_000)
  )
  desk.shot(join(pictures, 'copy.png'))
  const row = await until(async () => {
    const place = JSON.parse(readFileSync(join(data, 'blood-sidebar-window.json'), 'utf8'))
    return place
  }, 5000)
  await desk.click(row.x + 80, row.y + 162)
  await sleep(4000)
  desk.shot(join(pictures, 'copy-open.png'))
} catch (error) {
  check('the run finished', false, error.stack)
} finally {
  writeFileSync(join(dir, 'app.log'), log.join(''))
  // The way a person quits: the window manager's own close key on the Orca window.
  const main = childNamed(join(root, 'electron/electron'))
  if (main) {
    process.kill(main, 'SIGTERM')
  }
  await until(() => app.exitCode !== null, 20_000)
  check('quitting ends the sidebar too', !childNamed(join(repo, 'blood/out/orca-sidebar')))
  for (const line of execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' }).split(
    '\n'
  )) {
    if (line.includes(`${dir}/`) && Number.parseInt(line, 10) !== process.pid) {
      try {
        process.kill(Number.parseInt(line, 10), 'SIGKILL')
      } catch {}
    }
  }
  desk.close()
  screen.kill()
}
await sleep(1000)
check('nothing in the home folder changed', list(real).join('\n') === before)

const outside = new Map()
const reads = new Set()
for (const line of readFileSync(trace, 'latin1').split('\n')) {
  const failed = / = -1 /.test(line)
  const name = line.match(/^\d+ +(\w+)\(/)?.[1]
  const paths = [...line.matchAll(/"(\/[^"]*)"/g)].map((each) => each[1])
  if (!name || paths.length === 0) {
    continue
  }
  const writes = /^open|^creat/.test(name)
    ? /O_WRONLY|O_RDWR|O_CREAT|O_TRUNC/.test(line)
    : !/^(connect|execve|chdir)$/.test(name)
  for (const each of paths) {
    const own = each === root || each.startsWith(`${root}/`)
    if (writes && !own && !/^\/(dev|proc)\//.test(each)) {
      const key = each.replace(/\d{3,}/g, 'N').replace(/[0-9a-f]{8,}/g, 'X')
      outside.set(key, `${name}${failed ? ' (refused)' : ''}`)
    }
    if (!writes && !own && each.startsWith(real)) {
      reads.add(`${name} ${each}${failed ? ' (not there)' : ''}`)
    }
  }
}
console.log('\nwritten outside its own folder:')
console.log([...outside].map(([path, how]) => `  ${how} ${path}`).join('\n') || '  nothing')
console.log("\nread in the person's home folder:")
console.log([...reads].map((each) => `  ${each}`).join('\n') || '  nothing')
process.exit(results.every(Boolean) ? 0 : 1)
