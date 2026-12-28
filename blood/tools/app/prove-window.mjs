// Proves the Blood sidebar in its own window beside the whole Orca app, with a real pointer on a private screen.
//   node blood/tools/app/prove-window.mjs WORK_DIR PICTURES DESK_TOOLS
// needs `pnpm build:electron-vite` and the program at blood/out/orca-sidebar first
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { call, fill, THREADS } from '../live/server.mjs'
import { startApp, virtualScreen } from './app.mjs'
import { childNamed, openDesk } from './desk.mjs'

const [dir, pictures, tools] = process.argv.slice(2, 5).map((each) => resolve(each))
const program = resolve(import.meta.dirname, '../../out/orca-sidebar')
mkdirSync(pictures, { recursive: true })
const settings = { theme: 'dark', experimentalUnifiedSidebar: true, experimentalBloodSidebar: true }
const results = []
const check = (what, ok, seen = '') => {
  results.push(Boolean(ok))
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${seen === '' ? '' : `: ${seen}`}`)
}
const until = async (test, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) {
    const got = await test()
    if (got) {
      return got
    }
  }
  return null
}

const TOP = 101
const HEIGHTS = { heading: 30, gap: 8, more: 28, done: 30 }
const screen = await virtualScreen(`${process.env.HOME}/.cache/orca-blood/sysroot`)
const desk = await openDesk(tools, `${dir}-desk`)
let run

/** Keeps what Orca last sent to the sidebar, to know where each row is. */
const listen = (app) =>
  app.evaluate(({ ipcMain }) => {
    const handlers = ipcMain._invokeHandlers
    const feed = handlers.get('bloodSidebar:feed')
    handlers.set('bloodSidebar:feed', (event, line) => {
      globalThis.lastFeed = line
      return feed(event, line)
    })
    const menu = handlers.get('bloodSidebar:menu')
    handlers.set('bloodSidebar:menu', (event, shown) => {
      globalThis.lastMenu = shown
      return menu(event, shown)
    })
  })
try {
  const start = async (keep) => {
    run = await startApp(dir, { settings, libs: process.env.LD_LIBRARY_PATH, keep })
    await listen(run.app).catch(() => {})
  }
  await start(false)
  const sidebar = () => childNamed(program)
  const seen = () => {
    const pid = sidebar()
    return pid ? (desk.windows(pid)[0] ?? null) : null
  }
  const orca = () =>
    run.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds())
  const inFront = () =>
    run.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFocused())
  const place = () => JSON.parse(readFileSync(join(run.data, 'blood-sidebar-window.json'), 'utf8'))
  const feed = async () => JSON.parse(await run.app.evaluate(() => globalThis.lastFeed))
  const spot = async (title) => {
    const { rows, threads, projects, detailed } = await feed()
    const at = place()
    let y = TOP
    for (const row of rows) {
      const height = HEIGHTS[row.kind] ?? (detailed ? 64 : 30)
      const name =
        row.kind === 'thread'
          ? threads[row.at].title
          : row.kind === 'heading'
            ? projects[row.at].name
            : row.kind
      if (name === title) {
        return { x: at.x + 60, y: at.y + y + height / 2, right: at.x + at.width }
      }
      y += height
    }
    throw new Error(`no row ${title} in ${rows.map((row) => row.kind).join(' ')}`)
  }
  const click = async (title, button) => {
    const { x, y } = await spot(title)
    await desk.click(x, y, button)
  }
  const menu = () => run.app.evaluate(() => globalThis.lastMenu)
  const lines = async () =>
    ((await menu())?.items ?? []).map(({ label, line }) => (line ? '-' : label))
  const menuWith = (label) =>
    until(async () => (await lines()).some((each) => each.startsWith(label)))
  /** Clicks a line of the menu Blood is showing. */
  const pick = async (label) => {
    await menuWith(label)
    await sleep(300)
    const { x, y, items } = await menu()
    const at = place()
    const tall = 10 + items.reduce((sum, { line }) => sum + (line ? 9 : 28), 0)
    const index = items.findIndex((each) => each.label?.startsWith(label))
    const above = items.slice(0, index).reduce((sum, { line }) => sum + (line ? 9 : 28), 0)
    await desk.click(
      at.x + Math.max(6, Math.min(x, at.width - 214)) + 40,
      at.y + Math.max(6, Math.min(y, at.height - tall - 6)) + 5 + above + 14
    )
  }
  const frontTitle = async () => {
    const { threads, front } = await feed()
    return threads.find(({ id }) => id === front)?.title
  }
  const shot = async (name) => {
    await sleep(500)
    desk.shot(join(pictures, `${name}.png`))
  }

  check('the sidebar window opens with Orca', await until(seen, 30_000))
  await sleep(2500)
  const first = place()
  const beside = await orca()
  check(
    'it stands beside the Orca window',
    first.x + first.width <= beside.x + 1,
    `sidebar ${first.x}..${first.x + first.width}, Orca from ${beside.x}`
  )
  const world = await fill(dir, run.data)
  await until(async () => (await feed()).threads.length >= 5, 20_000)
  await sleep(4000)
  const { page } = run
  const tidy = async () => {
    for (const name of ['Not now', 'No thanks', 'Got it', 'Dismiss']) {
      await page
        .getByRole('button', { name, exact: true })
        .first()
        .click({ timeout: 1200 })
        .catch(() => {})
    }
  }
  await tidy()
  check(
    'the old place of the sidebar in Orca is closed',
    (await page.locator('[data-thread-list-row]').count()) === 0 &&
      (await page.locator('[data-blood-sidebar]').count()) === 0
  )

  await click(THREADS.lockfile)
  check(
    'a click opens the thread in Orca',
    await until(async () => (await frontTitle()) === THREADS.lockfile),
    await frontTitle()
  )
  check('and brings the Orca window forward', await until(inFront, 3000))
  await sleep(2000)
  await tidy()
  await shot('window-open')

  await call(run.data, 'terminal.send', { terminal: world.terminals.totals, text: 'done\r' })
  check(
    'a status change reaches the sidebar',
    await until(
      async () =>
        (await feed()).threads.find(({ title }) => title === THREADS.totals)?.mark !== 'working'
    )
  )

  await click(THREADS.cards, 3)
  await menuWith('Open')
  await shot('window-menu')
  const threadLines = await lines()
  check(
    "the row menu has the React menu's lines",
    threadLines.includes('Copy ID') && threadLines.at(-1) === 'Delete thread',
    threadLines.join(' | ')
  )
  const marked = async () =>
    (await feed()).threads.find(({ title }) => title === THREADS.cards).mark
  const before = await marked()
  await pick('Mark as ')
  check(
    'the row menu works',
    await until(async () => (await marked()) !== before),
    `${before || 'read'} to ${(await marked()) || 'read'}`
  )

  const at = place()
  await desk.click(at.x + at.width - 46, at.y + 84)
  await menuWith('Sort by')
  await shot('window-filter')
  check('the filter button opens the options', true, (await lines()).join(' | '))
  await pick('Sort by')
  check('a submenu takes its place', await menuWith('Name'), (await lines()).join(' | '))
  desk.xdo('key', 'Escape')
  check(
    'Escape closes it in Orca too',
    await until(async () => (await page.locator('[role=menu]').count()) === 0)
  )

  await click('billing', 3)
  check(
    'a heading has the project menu',
    await menuWith('Project Settings'),
    (await lines()).join(' | ')
  )
  await shot('window-project-menu')
  await pick('New group from project')
  const question = page.getByRole('dialog').first()
  await question.waitFor({ timeout: 8000 })
  check('its dialog opens in Orca, which comes forward', await until(inFront, 4000))
  desk.xdo('key', 'ctrl+a')
  desk.xdo('type', 'Money')
  desk.xdo('key', 'Return')
  const hasGroup = async (name) => (await feed()).projects.some((each) => each.name === name)
  check('the new group gets its name', await until(() => hasGroup('Money')))
  await sleep(500)
  const group = await spot('Money')
  desk.xdo('mousemove', group.x, group.y)
  await sleep(300)
  await desk.click(group.right - 25, group.y)
  check('a group has its own menu', await menuWith('Rename'), (await lines()).join(' | '))
  await pick('Rename')
  await question.waitFor({ timeout: 8000 })
  await until(inFront, 4000)
  desk.xdo('key', 'ctrl+a')
  desk.xdo('type', 'Accounts')
  desk.xdo('key', 'Return')
  check('a group is renamed', await until(() => hasGroup('Accounts')))
  await sleep(500)

  const rows = async () => (await feed()).rows.filter(({ kind }) => kind === 'thread').length
  const all = await rows()
  await click('billing')
  check(
    'a heading folds',
    await until(async () => (await rows()) === all - 1),
    `${all} to ${await rows()} threads`
  )
  await click('billing')
  await until(async () => (await rows()) === all)

  await desk.click(at.x + 80, at.y + 24)
  check(
    'Search opens in Orca',
    await page
      .getByRole('dialog')
      .first()
      .waitFor({ timeout: 8000 })
      .then(
        () => true,
        () => false
      )
  )
  check('with the keyboard', await until(inFront, 3000))
  desk.xdo('type', 'guide')
  await shot('window-search')
  await page.keyboard.press('Escape')
  await desk.click(at.x + at.width - 20, at.y + 24)
  check(
    'New opens the start page in Orca',
    await page
      .getByText('What should we work on?')
      .waitFor({ timeout: 8000 })
      .then(
        () => true,
        () => false
      )
  )
  await shot('window-new')

  await desk.click(at.x + 20, at.y + at.height - 18)
  check(
    'Settings opens',
    await page
      .getByRole('button', { name: /Back to app|Back/ })
      .first()
      .waitFor({ timeout: 8000 })
      .then(
        () => true,
        () => false
      )
  )
  check('and the sidebar stays', seen())
  await shot('window-settings')
  await click(THREADS.runner)
  check(
    'a click leaves Settings for the thread',
    await until(async () => (await frontTitle()) === THREADS.runner)
  )

  // Moving it, closing it, and the ways back.
  const id = seen()
  desk.xdo('windowsize', id, 340, 700)
  desk.xdo('windowmove', id, 40, 120)
  await sleep(2500)
  const moved = place()
  check(
    'a new place is remembered',
    moved.width === 340 && moved.height === 700,
    JSON.stringify(moved)
  )
  desk.xdo('windowactivate', '--sync', id)
  desk.xdo('key', 'alt+F4')
  check(
    'closing it leaves Orca running',
    (await until(() => !sidebar())) && !run.app.process().exitCode
  )
  check('and says how to get it back', await page.getByText('Sidebar window closed').isVisible())
  await shot('window-closed')
  await page.getByRole('button', { name: 'Show again' }).click()
  check('Show again opens it', await until(seen))
  await sleep(2500)
  check(
    'where it was',
    Math.abs(place().x - moved.x) < 3 && place().width === 340,
    JSON.stringify(place())
  )
  desk.xdo('windowactivate', await until(seen))
  await page.keyboard.press('Control+b')
  check('the sidebar shortcut closes it', await until(() => !sidebar()))
  await page.keyboard.press('Control+b')
  check('and opens it', await until(seen))
  await sleep(1500)

  await run.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setFullScreen(true)
  )
  check(
    'full screen moves it into Orca',
    (await page
      .locator('[data-blood-sidebar]')
      .waitFor({ timeout: 8000 })
      .then(
        () => true,
        () => false
      )) && !sidebar()
  )
  await shot('window-full-screen')
  await run.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setFullScreen(false)
  )
  check('and back out again', await until(seen))
  await sleep(1500)

  await run.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize())
  check('it hides with Orca', (await until(() => !seen())) && sidebar())
  await run.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].restore())
  check('and comes back with it', await until(seen))

  process.kill(sidebar(), 'SIGKILL')
  check(
    'after a crash it starts again',
    await until(async () => {
      await sleep(300)
      return seen()
    })
  )
  await sleep(1000)
  process.kill(sidebar(), 'SIGKILL')
  check(
    'after a second one the sidebar is in Orca',
    await page
      .locator('[data-blood-sidebar]')
      .waitFor({ timeout: 8000 })
      .then(
        () => true,
        () => false
      )
  )
  await shot('window-crashed')
  await page.getByRole('button', { name: 'Open it again' }).click()
  check('Open it again works', await until(seen))
  await sleep(1500)
  const last = place()

  writeFileSync(join(dir, 'app.log'), run.log())
  await run.stop()
  check('quitting Orca closes it', await until(() => !sidebar()))
  await start(true)
  check('the next start opens it', await until(seen, 30_000))
  await sleep(2500)
  check(
    'in the same place',
    Math.abs(place().x - last.x) < 3 && place().height === last.height,
    JSON.stringify(place())
  )
  await shot('window-restart')
} catch (error) {
  check('the run finished', false, error.stack)
  desk.shot(join(dir, 'failed.png'))
} finally {
  if (run) {
    writeFileSync(join(dir, 'app-last.log'), run.log())
    await run.stop()
  }
  desk.close()
  screen.kill()
}
process.exit(results.every(Boolean) ? 0 : 1)
