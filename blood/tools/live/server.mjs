// A throwaway Orca server with its own home, data folder and port, filled through Orca's own calls.
// The threads are test content: their agents are agent.sh, but every state travels Orca's normal path.
import { spawn, execFileSync } from 'node:child_process'
import { createConnection } from 'node:net'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const repo = resolve(import.meta.dirname, '../../..')
export const THREADS = {
  totals: 'Fix the checkout totals',
  runner: 'Which runner should this use?',
  lockfile: 'Audit the lockfile',
  guide: 'Update the guide',
  cards: 'Retry failed card payments'
}

const until = async (what, check, ms = 30_000) => {
  for (
    const end = Date.now() + ms;
    Date.now() < end;
    await new Promise((r) => setTimeout(r, 100))
  ) {
    const got = await check()
    if (got) {
      return got
    }
  }
  throw new Error(`gave up waiting for ${what}`)
}

/** One request on the server's private socket. */
export function call(data, method, params = {}) {
  const { transports, authToken } = JSON.parse(
    readFileSync(join(data, 'orca-runtime.json'), 'utf8')
  )
  return new Promise((done, fail) => {
    const socket = createConnection(transports.find((each) => each.kind !== 'websocket').endpoint)
    let text = ''
    socket
      .setEncoding('utf8')
      .on('error', fail)
      .on('data', (chunk) => {
        text += chunk
        for (const line of text.split('\n').slice(0, -1)) {
          const answer = JSON.parse(line)
          if ('ok' in answer) {
            socket.destroy()
            if (answer.ok) {
              done(answer.result)
            } else {
              fail(new Error(`${method}: ${JSON.stringify(answer.error)}`))
            }
            return
          }
        }
        text = text.slice(text.lastIndexOf('\n') + 1)
      })
    socket.write(`${JSON.stringify({ id: '1', authToken, method, params })}\n`)
  })
}

export async function startServer(dir, port) {
  const orcad = join(repo, 'out/orcad-bun')
  const data = join(dir, 'data')
  const home = join(dir, 'home')
  rmSync(dir, { recursive: true, force: true })
  for (const each of [data, home]) {
    mkdirSync(each, { recursive: true })
  }
  writeFileSync(join(home, '.bashrc'), "PS1='test$ '\n")
  cpSync(join(import.meta.dirname, 'agent.sh'), join(dir, 'agent.sh'))
  const log = []
  let child
  const launch = async () => {
    log.length = 0
    // Nothing from the caller's environment: a real Orca on this machine leaves its own variables there.
    child = spawn(join(orcad, 'orcad'), ['--port', String(port), '--json'], {
      cwd: dir,
      env: {
        HOME: home,
        ORCA_USER_DATA: data,
        ORCA_BACKGROUND_LAUNCH: '1',
        PATH: '/usr/local/bin:/usr/bin:/bin',
        SHELL: '/bin/bash',
        LANG: 'C.UTF-8',
        TERM: 'xterm-256color'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    child.stdout.on('data', (chunk) => log.push(chunk))
    child.stderr.on('data', (chunk) => log.push(chunk))
    await until(
      'the server',
      () => {
        if (child.exitCode !== null) {
          throw new Error('the server stopped')
        }
        return Buffer.concat(log).includes('orca_server_ready')
      },
      120_000
    )
  }
  const quit = async () => {
    child.kill('SIGTERM')
    await until(
      'the server to stop',
      () => child.exitCode !== null || child.signalCode !== null,
      20_000
    ).catch(() => child.kill('SIGKILL'))
  }
  // Terminals outlive an Orca server on purpose, so the helpers holding them are ended by name.
  const sweep = () => {
    for (const line of execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' }).split(
      '\n'
    )) {
      if (line.includes(orcad) && line.includes(dir)) {
        process.kill(Number.parseInt(line, 10), 'SIGKILL')
      }
    }
  }
  const stop = async () => {
    await quit()
    sweep()
  }
  try {
    await launch()
  } catch (error) {
    await stop()
    throw new Error(`${error.message}\n${Buffer.concat(log)}`)
  }
  return { data, stop, restart: () => quit().then(launch) }
}

function gitRepo(path) {
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args],
      { cwd: path, stdio: 'ignore' }
    )
  mkdirSync(path, { recursive: true })
  writeFileSync(join(path, 'README.md'), '# Test project\n')
  git('init', '-b', 'main')
  git('add', '.')
  git('commit', '-m', 'Start')
}

/** Two projects, three workspaces, five threads. Returns each thread's terminal. */
export async function fill(dir, data) {
  for (const name of ['storefront', 'billing']) {
    gitRepo(join(dir, name))
    await call(data, 'repo.add', { path: join(dir, name) })
  }
  const { repos } = await call(data, 'repo.list')
  const id = (name) => repos.find((each) => each.displayName === name).id
  const { worktree: docs } = await call(data, 'worktree.create', {
    repo: `id:${id('storefront')}`,
    name: 'docs-refresh'
  })
  const { worktrees } = await call(data, 'worktree.list')
  const main = (name) =>
    worktrees.find((each) => each.repoId === id(name) && each.id !== docs.id).id
  const terminals = {}
  const open = async (key, worktree, app, state, then = '', title = THREADS[key]) => {
    const { terminal } = await call(data, 'terminal.create', {
      worktree: `id:${worktree}`,
      title,
      command: `sh ${join(dir, 'agent.sh')} ${app} ${state} ${then}`
    })
    terminals[key] = terminal.handle
  }
  await open('totals', main('storefront'), 'codex', 'working')
  await open('runner', main('storefront'), 'claude', 'ask')
  await open('lockfile', main('storefront'), 'gemini', 'fail')
  await open('guide', docs.id, 'claude', 'done', 'shell')
  await open('cards', main('billing'), 'codex', 'done')
  return { terminals, open, docs: docs.id }
}

if (import.meta.main) {
  const dir = resolve(process.argv[2])
  const server = await startServer(dir, Number(process.argv[3] ?? 6871))
  const stop = () => server.stop().then(() => process.exit())
  process.on('SIGTERM', stop).on('SIGINT', stop)
  await fill(dir, server.data)
  console.log(`ready: ${server.data}`)
}
