// Eyes and hands for the Mac test copy (blood/mac/build.sh --test FOLDER). Its window is never shown.
//   node blood/tools/app/mac.mjs FOLDER start [--fresh]      the app, until it is ended
//   import { connect } from './mac.mjs'                       a page in the app that runs
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from '@stablyai/playwright-test'

const PORT = 9471
const MAIN_PORT = 9472

export function start(root, fresh) {
  // The person's own copy looks the same from outside, and --fresh throws threads away.
  const plist = join(root, 'Orca Blood Test.app/Contents/Info.plist')
  const id = execFileSync('plutil', ['-extract', 'CFBundleIdentifier', 'raw', plist], {
    encoding: 'utf8'
  }).trim()
  if (id !== 'blood.orca.test') {
    throw new Error(`${root} is not a test copy`)
  }
  if (fresh) {
    for (const each of ['data', 'work']) {
      rmSync(join(root, each), { recursive: true, force: true })
    }
    mkdirSync(join(root, 'data'), { mode: 0o700 })
    cpSync(
      join(import.meta.dirname, '../../mac/first-settings.json'),
      join(root, 'data/orca-data.json')
    )
  }
  mkdirSync(join(root, 'work'), { recursive: true })
  cpSync(join(import.meta.dirname, '../live/agent.sh'), join(root, 'work/agent.sh'))
  // Nothing from the caller's environment: a real Orca leaves its own variables there.
  return spawn(
    join(root, 'Orca Blood Test.app/Contents/MacOS/orca-blood'),
    [`--remote-debugging-port=${PORT}`, `--inspect=${MAIN_PORT}`],
    {
      env: {
        USER: process.env.USER,
        LOGNAME: process.env.USER,
        SHELL: '/bin/zsh',
        LANG: 'en_US.UTF-8',
        ORCA_BACKGROUND_LAUNCH: '1'
      },
      stdio: 'inherit'
    }
  )
}

export async function connect() {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`)
  const page = browser
    .contexts()
    .flatMap((each) => each.pages())
    .find((each) => each.url().includes('index.html'))
  if (!page) {
    throw new Error('the Orca window is not there')
  }
  // Playwright would pin the page to light; it has to follow macOS.
  await page.emulateMedia({ colorScheme: null })
  return { browser, page }
}

/** Runs code in the app's main process; `electron` is there. */
export async function inMain(code) {
  const [target] = await (await fetch(`http://127.0.0.1:${MAIN_PORT}/json`)).json()
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, fail) => {
    socket.onopen = done
    socket.onerror = fail
  })
  try {
    return await new Promise((done, fail) => {
      socket.onmessage = ({ data }) => {
        const { result } = JSON.parse(data)
        if (result.exceptionDetails) {
          fail(new Error(JSON.stringify(result.exceptionDetails)))
        } else {
          done(result.result.value)
        }
      }
      socket.send(
        JSON.stringify({
          id: 1,
          method: 'Runtime.evaluate',
          params: {
            expression: `(async () => { const electron = process.mainModule?.require('electron') ?? process.getBuiltinModule('module').createRequire(process.cwd() + '/')('electron'); ${code} })()`,
            awaitPromise: true,
            returnByValue: true
          }
        })
      )
    })
  } finally {
    socket.close()
  }
}

/** Every program that runs from the test folder: CPU seconds so far, by its command. */
export function cpuSeconds(root) {
  const seconds = {}
  for (const line of execFileSync('ps', ['-axo', 'pid=,time=,command='], {
    encoding: 'utf8'
  }).split('\n')) {
    const [, pid, minutes, rest, command] = line.match(/^\s*(\d+)\s+(\d+):([\d.]+)\s+(.*)$/) ?? []
    if (command?.startsWith(`${root}/`)) {
      const kind = command.match(/--type=([\w-]+)/)?.[1] ?? 'main'
      seconds[`${kind} ${pid}`] = Number(minutes) * 60 + Number(rest)
    }
  }
  return seconds
}

if (import.meta.main) {
  const root = resolve(process.argv[2])
  const child = start(root, process.argv.includes('--fresh'))
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => child.kill('SIGTERM'))
  }
  child.on('exit', (code) => process.exit(code ?? 1))
}
