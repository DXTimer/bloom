// The built Orca app with its own home, data folder and private screen, filled with test threads.
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron } from '@stablyai/playwright-test'

const repo = resolve(import.meta.dirname, '../../..')
const mac = process.platform === 'darwin'
const profile = () =>
  JSON.parse(
    execFileSync(
      join(repo, 'node_modules/.bin/bun'),
      [
        '-e',
        `import {getE2ECompletedOnboardingProfile as p} from './tests/e2e/desktop/electron-fixtures/e2e-completed-onboarding-profile'; console.log(JSON.stringify(p()))`
      ],
      { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
    )
  )

/** `libs` is the library path Electron needs on a server without a desktop. */
export async function startApp(
  dir,
  {
    settings = {},
    ui = {},
    libs,
    screen = ':97',
    keep = false,
    // On a Mac the window is never shown.
    visible = !mac && screen === ':97',
    more = {},
    scale = 1
  }
) {
  const data = join(dir, 'data')
  const home = join(dir, 'home')
  if (!keep) {
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(data, { recursive: true })
    mkdirSync(home, { recursive: true })
    writeFileSync(join(home, '.bashrc'), "PS1='test$ '\n")
    writeFileSync(join(home, '.gitconfig'), '[user]\nname = Test\nemail = test@example.invalid\n')
    cpSync(join(import.meta.dirname, '../live/agent.sh'), join(dir, 'agent.sh'))
    const base = profile()
    writeFileSync(
      join(data, 'orca-data.json'),
      JSON.stringify({
        ...base,
        settings: {
          ...base.settings,
          telemetry: { optedIn: false },
          sidebarSectionsIntro: 'dismissed',
          agentCliUpdateMode: 'off',
          ...settings
        },
        ui: { ...base.ui, ...ui }
      })
    )
  }
  // Nothing from the caller's environment: a real Orca on this machine leaves its own variables there.
  const env = {
    HOME: home,
    ORCA_E2E_HOME_DIR: home,
    ORCA_E2E_USER_DATA_DIR: data,
    // Only ever on the private screen below, never on someone's desktop.
    ...(visible ? { ORCA_E2E_FOREGROUND: '1' } : { ORCA_BACKGROUND_LAUNCH: '1' }),
    PATH: '/usr/local/bin:/usr/bin:/bin',
    SHELL: '/bin/bash',
    LANG: 'C.UTF-8',
    TERM: 'xterm-256color',
    DISPLAY: screen,
    LD_LIBRARY_PATH: libs ?? '',
    FONTCONFIG_FILE: process.env.FONTCONFIG_FILE ?? '',
    // The Blood window draws through this driver on a server without a graphics card.
    VK_DRIVER_FILES: process.env.VK_DRIVER_FILES ?? '',
    ...more
  }
  const app = await _electron.launch({
    executablePath: join(
      repo,
      'node_modules/electron/dist',
      mac ? 'Electron.app/Contents/MacOS/Electron' : 'electron'
    ),
    args: [
      ...(mac ? ['--use-mock-keychain', '--password-store=basic'] : []),
      '--no-sandbox',
      '--disable-gpu',
      '--disable-gpu-compositing',
      '--disable-gpu-sandbox',
      '--disable-dev-shm-usage',
      '--in-process-gpu',
      `--force-device-scale-factor=${scale}`,
      repo
    ],
    env,
    cwd: dir,
    timeout: 120_000
  })
  const log = []
  app.process().stdout.on('data', (chunk) => log.push(chunk))
  app.process().stderr.on('data', (chunk) => log.push(chunk))
  const page = await app.firstWindow({ timeout: 120_000 })
  page.on('console', (message) => log.push(`[page] ${message.type()} ${message.text()}\n`))
  page.on('pageerror', (error) => log.push(`[page error] ${error.stack}\n`))
  await page.waitForLoadState('domcontentloaded')
  // Terminals outlive Orca on purpose, so the helpers holding them are ended by name.
  const stop = async () => {
    const child = app.process()
    await Promise.race([app.close(), new Promise((done) => setTimeout(done, 20_000))])
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL')
    }
    for (const line of execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' }).split(
      '\n'
    )) {
      if (line.includes(`${dir}/`) && Number.parseInt(line, 10) !== process.pid) {
        try {
          process.kill(Number.parseInt(line, 10), 'SIGKILL')
        } catch {}
      }
    }
  }
  return { app, page, data, stop, log: () => log.join('') }
}

/** A `claude` that only answers with test text, so a bot here never reaches a real account. */
export function standInAgent(dir) {
  const bin = join(dir, 'bin')
  mkdirSync(bin, { recursive: true })
  const stub = join(repo, 'tests/e2e/fixtures/structured-claude-stub.cjs')
  writeFileSync(
    join(bin, 'claude'),
    `#!/bin/sh\nexec '${process.execPath}' '${stub}' '${join(dir, 'claude.jsonl')}' "$@"\n`,
    { mode: 0o755 }
  )
  return `${bin}:/usr/local/bin:/usr/bin:/bin`
}

export const BOTS = [
  ['Disk Space', 'D1'],
  ['Triage bot', 'K2'],
  ['Release manager', 'H1']
]

/** Bots as their owner makes them, in the window: Orca refuses this over its socket. */
export async function addBots(page, bots = BOTS) {
  for (const [name, mascot] of bots) {
    await page.evaluate(
      async (params) => {
        const { ok, error } = await window.api.runtime.call({ method: 'bots.create', params })
        if (ok === false) {
          throw new Error(JSON.stringify(error))
        }
      },
      { name, agent: 'claude', avatar: `mascot:${mascot}` }
    )
  }
}

/** Not needed on a Mac. Xvfb looks for xkbcomp in /usr/bin, so it gets a private view of /usr with the sysroot on top. */
export async function virtualScreen(sysroot, screen = ':97', size = '1600x1000') {
  if (mac) {
    return { kill() {} }
  }
  const child = spawn(
    'unshare',
    [
      '-rm',
      'bash',
      '-c',
      `mount -t overlay overlay -o lowerdir=${sysroot}/usr:/usr /usr && exec Xvfb ${screen} -screen 0 ${size}x24 -nolisten tcp -noreset`
    ],
    {
      stdio: 'ignore',
      env: { PATH: '/usr/bin:/bin', LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH }
    }
  )
  for (let i = 0; i < 50 && !existsSync(`/tmp/.X11-unix/X${screen.slice(1)}`); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return child
}
