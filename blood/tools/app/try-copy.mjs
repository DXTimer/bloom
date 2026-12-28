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
import { chromium } from '@stablyai/playwright-test'
import { call, fill } from '../live/server.mjs'
import { virtualScreen } from './app.mjs'
import { childNamed, openDesk } from './desk.mjs'

const PORT = 9397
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
theirs['.local/bin/codex'] = "#!/bin/sh\necho 'codex-cli 0.98.0'\n"
theirs['.local/bin/claude'] = readFileSync(join(import.meta.dirname, 'mac-claude.sh'), 'utf8')
theirs[
  'Library/Application Support/Claude/claude-code/2.1.354/darwin-arm64/claude.app/Contents/MacOS/claude'
] = '#!/bin/sh\necho "2.1.354 (Claude Code)"\necho "$HOME" > "$HOME/claude-ran.txt"\n'
for (const [name, text] of Object.entries(theirs)) {
  mkdirSync(join(real, name, '..'), { recursive: true })
  writeFileSync(join(real, name), text, { mode: /\/(bin|MacOS)\//.test(name) ? 0o755 : 0o644 })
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
/** What build.sh does each time, with the Linux Electron. */
function build() {
  rmSync(join(root, 'electron'), { recursive: true, force: true })
  execFileSync(
    'bash',
    [
      '-c',
      'set -euo pipefail; . "$1"; own_folders "$2" "$3" "$4"; own_claude "$2" "$3" "$4"',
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
  if (!existsSync(join(root, 'data/orca-data.json'))) {
    cpSync(join(repo, 'blood/mac/first-settings.json'), join(root, 'data/orca-data.json'))
  }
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
}
build()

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
const start = () => {
  // The caller's variables point at the person's folders on purpose: none may get through.
  const app = spawn(
    strace,
    [
      '-f',
      '-qq',
      '-s',
      '300',
      '-A',
      '-o',
      trace,
      '-e',
      'trace=openat,open,creat,mkdir,mkdirat,rename,renameat,renameat2,unlink,unlinkat,rmdir,link,linkat,symlink,symlinkat,chmod,fchmodat,truncate,utimensat,bind,connect,execve,chdir',
      join(root, 'orca-blood'),
      `--remote-debugging-port=${PORT}`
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
}
/** The way a person quits: Orca ends its own children. */
const quit = async () => {
  const main = childNamed(join(root, 'electron/electron'))
  if (main) {
    process.kill(main, 'SIGTERM')
  }
  await until(() => !childNamed(join(root, 'electron/electron')), 20_000)
  // The tracer waits for the terminal helper too, which stays on purpose.
  await sleep(3000)
}
/** The Blood sidebar in the copy's own window. */
const sidebar = async (visible = true) => {
  const browser = await until(
    () => chromium.connectOverCDP(`http://127.0.0.1:${PORT}`).catch(() => null),
    90_000
  )
  const page = await until(
    () =>
      browser
        .contexts()
        .flatMap((each) => each.pages())
        .find((each) => each.url().includes('index.html')),
    60_000
  )
  const panel = page.locator('[data-blood-sidebar]')
  if (visible) {
    await panel.waitFor({ timeout: 60_000 })
  }
  return { page, panel, pages: () => browser.contexts().flatMap((each) => each.pages()).length }
}
const floats = async ({ page, panel, pages }) => {
  const at = await panel.boundingBox()
  const float = await page.locator('[data-sidebar-floats]').count()
  return at.x >= 8 && float === 1 && pages() === 1 && !childNamed(native)
}
const native = join(repo, 'blood/out/orca-sidebar')
const rows = ({ panel }) =>
  panel.locator('[data-thread-target]').evaluateAll((all) => all.map((each) => each.clientHeight))
start()
const data = join(root, 'data')
try {
  let shown = await sidebar()
  check('it starts with the sidebar floating in its one window', await floats(shown))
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
  const claude = await call(data, 'terminal.create', {
    worktree: `id:${(await call(data, 'worktree.list')).worktrees[0].id}`,
    title: 'Claude',
    command: 'claude'
  })
  const ran = join(root, 'home/claude-ran.txt')
  check(
    "claude starts in the copy, with the copy's home",
    claude.terminal.handle &&
      (await until(
        () => existsSync(ran) && readFileSync(ran, 'utf8').trim() === `${root}/home`,
        15_000
      ))
  )
  desk.shot(join(pictures, 'copy.png'))
  const heights = await rows(shown)
  check('its rows are compact', heights.length > 0 && heights.every((each) => each < 32), heights)
  await shown.panel.locator('[data-thread-target]').first().dispatchEvent('click')
  await sleep(4000)
  desk.shot(join(pictures, 'copy-open.png'))

  const { page } = shown
  await page.getByRole('button', { name: 'Settings', exact: true }).last().click()
  await sleep(1500)
  const text = await page.locator('body').innerText()
  check(
    'Settings > General says nothing about updates',
    !/check for updates|checks in the background|automatic updates/i.test(text)
  )
  desk.shot(join(pictures, 'copy-settings.png'))
  const refusals = await page.evaluate(async () => {
    const api = window.api.updater
    const said = async (run) =>
      String(
        await run().then(
          (value) => value?.message ?? 'went through',
          (error) => error.message
        )
      )
    return [
      await said(() => api.check()),
      await said(() => api.download()),
      await said(() => api.quitAndInstall()),
      await said(() => api.listBuilds('stable'))
    ]
  })
  check(
    'and nothing can check for, fetch or install one',
    refusals.every((each) => /Updates are off/.test(each)),
    refusals.map((each) => each.slice(-40))
  )
  await page.keyboard.press('Escape')
  await sleep(1000)

  const settingsNow = async () => (await call(data, 'settings.get')).settings
  const threads = async () =>
    (await call(data, 'worktree.list')).worktrees
      .map(({ id }) => id)
      .sort()
      .join(' ')
  const before = await threads()
  await call(data, 'settings.update', { compactWorktreeCards: true, prAutoRefresh: 'off' })
  await sleep(3000)
  const settings = JSON.stringify(await settingsNow())
  check('a setting is changed', (await settingsNow()).prAutoRefresh === 'off')
  const front = () => shown.page
  const hide = async () => {
    await front().keyboard.press('Control+b')
    await sleep(3000)
    return front().locator('[data-blood-sidebar]').count()
  }
  check('the sidebar can be hidden', (await hide()) === 0)
  await quit()
  // The first copies never showed the panel, so they left no note of it.
  rmSync(join(data, 'blood-panel-shown'))
  // As the first copies left it: a window of its own chosen, and no choice about the rows.
  const file = join(data, 'orca-data.json')
  const saved = JSON.parse(readFileSync(file, 'utf8'))
  saved.settings.bloodSidebarLayout = 'detached'
  writeFileSync(file, JSON.stringify(saved))
  const left = execFileSync('ps', ['-axo', 'command='], { encoding: 'utf8' })
    .split('\n')
    .filter((line) => line.startsWith(`${root}/electron/`))
  check(
    'after quitting nothing looks like the open app',
    !left.some((line) => line.includes('--use-mock-keychain')),
    `${left.length} helper left`
  )
  execFileSync('bash', [
    '-c',
    '. "$1"; end_helpers "$2" none',
    'x',
    join(repo, 'blood/mac/own-folders.sh'),
    root
  ])
  build()
  start()
  shown = await sidebar()
  check('built again over the old one, it starts', true)
  await sleep(8000)
  check('with the same workspaces', (await threads()) === before)
  const kept = { ...(await settingsNow()), bloodSidebarLayout: undefined }
  const were = { ...JSON.parse(settings), bloodSidebarLayout: undefined }
  check('and the same settings', JSON.stringify(kept) === JSON.stringify(were))
  check('a saved window of its own now floats', await floats(shown))
  const again = await rows(shown)
  check('and the rows are compact', again.length > 0 && again.every((each) => each < 32), again)
  desk.shot(join(pictures, 'copy-again.png'))
  check('hidden again', (await hide()) === 0)
  await quit()
  start()
  const last = await sidebar(false)
  await sleep(6000)
  check('and after that it stays hidden, as the person left it', (await last.panel.count()) === 0)
} catch (error) {
  check('the run finished', false, error.stack)
} finally {
  writeFileSync(join(dir, 'app.log'), log.join(''))
  await quit()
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
