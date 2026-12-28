// Proves the Blood sidebar inside the whole Orca app and takes pictures of it.
//   node blood/tools/app/prove.mjs WORK_DIR PICTURES     needs `pnpm build:electron-vite` first
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { call, fill, THREADS } from '../live/server.mjs'
import { startApp, virtualScreen } from './app.mjs'
import { childNamed } from './desk.mjs'

const [dir, pictures] = process.argv.slice(2, 4).map((each) => resolve(each))
mkdirSync(pictures, { recursive: true })
const libs = process.env.LD_LIBRARY_PATH
const settings = {
  theme: 'dark',
  experimentalUnifiedSidebar: true,
  experimentalBloodSidebar: true,
  bloodSidebarLayout: 'attached'
}
const results = []
const check = (what, ok, seen = '') => {
  results.push({ what, ok: Boolean(ok), seen })
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${seen === '' ? '' : `: ${seen}`}`)
}

const screen = await virtualScreen(`${process.env.HOME}/.cache/orca-blood/sysroot`)
let run
try {
  run = await startApp(dir, { settings, libs })
  const { page, data } = run
  const shot = (name) => page.screenshot({ path: join(pictures, `${name}.png`) })
  const blood = page.locator('[data-blood-sidebar]')
  const button = (name) => blood.getByRole('button', { name }).first()
  const middle = async (name) => {
    const box = await button(name).boundingBox()
    return [box.x + box.width / 2, box.y + box.height / 2]
  }
  const front = () => blood.locator('[aria-current]').getAttribute('aria-label')
  const click = async (name) => {
    await page.mouse.click(...(await middle(name)))
    await sleep(600)
  }
  await blood.waitFor({ timeout: 60_000 })
  const world = await fill(dir, data)
  await button(THREADS.cards).waitFor({ timeout: 30_000 })
  await sleep(4000)
  // Notices for new users, which can come one after another.
  const tidy = async () => {
    for (const name of ['Not now', 'No thanks', 'Got it', 'Dismiss']) {
      const notice = page.getByRole('button', { name, exact: true }).first()
      await notice.click({ timeout: 1500 }).catch(() => {})
    }
  }
  await tidy()
  check(
    'no React thread list beside it',
    (await page.locator('[data-thread-list-row]').count()) === 0
  )

  await click(THREADS.lockfile)
  await sleep(2000)
  await tidy()
  await page.mouse.move(800, 500)
  await sleep(1500)
  check('a click opens the thread', (await front())?.startsWith(THREADS.lockfile), await front())
  await shot('full-app-blood')

  await call(data, 'terminal.send', { terminal: world.terminals.totals, text: 'done\r' })
  await sleep(1500)
  await shot('full-app-status')

  await page.mouse.move(...(await middle(THREADS.cards)))
  await sleep(400)
  await shot('full-app-hover')
  await page.mouse.click(...(await middle(THREADS.cards)), { button: 'right' })
  await sleep(600)
  check(
    'right-click opens the menu',
    await page.getByRole('menuitem', { name: 'Mark as done' }).isVisible()
  )
  await shot('full-app-menu')
  await page.keyboard.press('Escape')
  await sleep(400)

  await click('Thread options')
  check(
    'the filter button opens the options',
    await page.locator('[data-radix-popper-content-wrapper]').first().isVisible()
  )
  await shot('full-app-filter')
  await page.keyboard.press('Escape')
  await sleep(400)

  await page.mouse.click(...(await middle(/^billing$/)), { button: 'right' })
  check(
    'a heading has the project menu',
    await page
      .getByRole('menuitem', { name: 'Project Settings' })
      .waitFor({ timeout: 4000 })
      .then(
        () => true,
        () => false
      )
  )
  await shot('full-app-project-menu')
  await page.keyboard.press('Escape')
  await sleep(400)

  await click('Search')
  const dialog = () =>
    page
      .getByRole('dialog')
      .first()
      .waitFor({ timeout: 10_000 })
      .then(
        () => true,
        () => false
      )
  check('Search opens over it', await dialog())
  await shot('full-app-search')
  await page.keyboard.press('Escape')
  await sleep(400)

  await click('New workspace')
  await sleep(1500)
  check('New opens the start page', await page.getByText('What should we work on?').isVisible())
  await shot('full-app-new')
  await click(THREADS.lockfile)

  const rows = () => blood.locator('[data-thread-target]').count()
  const before = await rows()
  await click(/^billing/)
  check('a heading folds', (await rows()) === before - 1, `${before} to ${await rows()} threads`)
  await click(/^billing/)

  await page.mouse.move(...(await middle(THREADS.cards)))
  await sleep(300)
  const cards = await button(THREADS.cards).boundingBox()
  const done = blood.getByRole('button', { name: 'Mark as done' })
  const boxes = await Promise.all((await done.all()).map((each) => each.boundingBox()))
  const beside = boxes.find((box) => box.y >= cards.y && box.y < cards.y + cards.height)
  check('the row has a Done button', beside)
  await page.mouse.click(beside.x + beside.width / 2, beside.y + beside.height / 2)
  await sleep(1000)
  check(
    'Done moves the thread out of its project',
    (await blood.getByRole('button', { name: /^Done/ }).count()) === 1
  )
  await shot('full-app-done')

  await button(THREADS.runner).focus()
  await page.keyboard.press('Enter')
  await sleep(800)
  check(
    'Enter on a focused row opens it',
    (await front())?.startsWith(THREADS.runner),
    await front()
  )

  const seam = await blood.boundingBox()
  await page.mouse.move(seam.x + seam.width, 500)
  await page.mouse.down()
  await page.mouse.move(seam.x + seam.width + 80, 500, { steps: 5 })
  await page.mouse.up()
  await sleep(600)
  const wider = await blood.boundingBox()
  check(
    'dragging the edge widens it',
    wider.width > seam.width + 40,
    `${seam.width} to ${wider.width}`
  )
  await shot('full-app-wide')

  const names = await blood
    .getByRole('button')
    .evaluateAll((all) => all.map((each) => each.getAttribute('aria-label')))
  check('every button has a name', names.every(Boolean), `${names.length} buttons`)

  await page.getByRole('button', { name: 'Settings', exact: true }).first().click()
  await page.getByText('Appearance', { exact: true }).first().click()
  await page.getByText('Own window', { exact: true }).first().click()
  await page.keyboard.press('Escape')
  await sleep(3000)
  check(
    'Settings moves it to its own window, once Settings is left',
    childNamed(resolve(import.meta.dirname, '../../out/orca-sidebar')) &&
      (await blood.count()) === 0
  )
} catch (error) {
  check('the run finished', false, error.stack)
  await run?.page.screenshot({ path: join(dir, 'failed.png') }).catch(() => {})
} finally {
  if (run) {
    writeFileSync(join(dir, 'app.log'), run.log())
    await run.stop()
  }
  screen.kill()
}
process.exit(results.every(({ ok }) => ok) ? 0 : 1)
