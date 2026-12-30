// Proves Studio with the Blood sidebar and bots in the whole app, and takes pictures at 2x.
//   node blood/tools/app/prove-studio.mjs WORK_DIR PICTURES     needs `pnpm build:electron-vite` first
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fill, THREADS } from '../live/server.mjs'
import { addBots, standInAgent, startApp, virtualScreen } from './app.mjs'

const [dir, pictures] = process.argv.slice(2, 4).map((each) => resolve(each))
mkdirSync(pictures, { recursive: true })
const results = []
const check = (what, ok, seen = '') => {
  results.push({ what, ok: Boolean(ok), seen })
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${seen === '' ? '' : `: ${seen}`}`)
}
const near = (a, b) => Math.abs(a - b) <= 1

const screen = await virtualScreen(
  `${process.env.HOME}/.cache/orca-blood/sysroot`,
  ':97',
  '2880x1800'
)
let run
try {
  run = await startApp(dir, {
    settings: {
      theme: 'dark',
      experimentalUnifiedSidebar: true,
      experimentalBloodSidebar: true,
      // As an earlier copy saved it.
      bloodSidebarLayout: 'detached'
    },
    libs: process.env.LD_LIBRARY_PATH,
    scale: 2,
    more: {
      get PATH() {
        return standInAgent(dir)
      }
    }
  })
  const { app, page, data } = run
  const shot = (name) => page.screenshot({ path: join(pictures, `${name}.png`) })
  const blood = page.locator('[data-blood-sidebar]')
  const button = (name) => blood.getByRole('button', { name }).first()
  const box = (selector) => page.locator(selector).first().boundingBox()
  const middle = async (name) => {
    const at = await button(name).boundingBox()
    return [at.x + at.width / 2, at.y + at.height / 2]
  }
  const click = async (name, options) => {
    await page.mouse.click(...(await middle(name)), options)
    await sleep(700)
  }
  const visible = (locator, timeout = 8000) =>
    locator.waitFor({ timeout }).then(
      () => true,
      () => false
    )
  const away = () => page.mouse.move(900, 600)
  const tidy = async () => {
    for (const name of ['Not now', 'No thanks', 'Got it', 'Dismiss']) {
      const notice = page.getByRole('button', { name, exact: true }).first()
      await notice.click({ timeout: 1000 }).catch(() => {})
    }
  }
  const set = async (settings) => {
    await page.evaluate((each) => window.api.settings.set(each), settings)
    await page.reload()
    await sleep(7000)
    await tidy()
    await away()
  }
  const bots = () => blood.getByRole('button', { name: /^(Disk Space|Triage bot|Release manager)/ })

  /** Opening a bot selects its chat; the top bar has its name. */
  const opened = async (name) =>
    (await blood.locator('[aria-current]').getAttribute('aria-label'))?.startsWith('Home Chat') &&
    (await page.locator('[data-studio-bar]').innerText()).includes(name)

  await blood.waitFor({ timeout: 60_000 })
  await fill(dir, data)
  await button(THREADS.cards).waitFor({ timeout: 30_000 })
  await sleep(4000)
  await tidy()

  // Without bots
  await shot('studio-no-bots')
  await click(/^New bot$/)
  check('without a bot, New bot opens the form', await visible(page.getByRole('dialog').first()))
  await page.keyboard.press('Escape')
  await sleep(500)
  await addBots(page)
  await bots().nth(2).waitFor({ timeout: 20_000 })
  await click(THREADS.lockfile)
  await sleep(4000)
  await tidy()
  await away()
  await sleep(1500)

  // The panel
  const measure = async () => ({
    panel: await box('[data-app-left-column]'),
    content: await box('[data-workspace-shell-content]'),
    bar: await box('[data-orca-status-bar]'),
    ...(await page.evaluate(() => ({ width: innerWidth, height: innerHeight })))
  })
  const shape = (all) => JSON.stringify(all, (_, v) => (typeof v === 'number' ? Math.round(v) : v))
  const inPlace = ({ panel, content, bar, height }) =>
    near(panel.x, 8) &&
    panel.y > 50 &&
    near(panel.y + panel.height, height - bar.height) &&
    near(content.x, panel.x + panel.width + 8) &&
    near(bar.x, 0)
  const look = () => page.evaluate(() => document.documentElement.dataset.look ?? null)
  const start = await measure()
  check('a saved earlier look opens in Studio', (await look()) === 'studio')
  check('the sidebar is a panel under the top bar', inPlace(start), shape(start))
  check('one Orca window', app.windows().length === 1)
  const heights = await blood
    .locator('[data-thread-target]')
    .evaluateAll((all) => all.map((each) => each.clientHeight))
  check(
    'rows are compact',
    heights.length > 0 && heights.every((each) => each < 32),
    heights.join()
  )
  await shot('studio')
  await page.mouse.move(...(await middle(THREADS.cards)))
  await sleep(400)
  await shot('studio-hover')

  // Bots
  check('every bot has a row', (await bots().count()) === 3)
  await click('Triage bot')
  await sleep(2500)
  check('a click opens the bot', await opened('Triage bot'))
  await away()
  await sleep(500)
  await shot('studio-bot-open')
  await click('Disk Space', { button: 'right' })
  check(
    'a right-click opens the bot menu',
    await visible(page.getByRole('menuitem', { name: 'Bot settings…' }))
  )
  await shot('studio-bot-menu')
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await sleep(600)
  const row = await button('Disk Space').boundingBox()
  const field = await page.locator('[data-blood-sidebar] input').boundingBox()
  check(
    'Rename edits on the row itself',
    field && field.y >= row.y && field.y + field.height <= row.y + row.height
  )
  await shot('studio-bot-rename')
  await page.keyboard.type('Disk watch')
  await page.keyboard.press('Enter')
  check('the new name stays', await visible(button('Disk watch')))
  await click(/^New bot, group/)
  check(
    'the plus has its menu',
    await visible(page.getByRole('menuitem', { name: 'Browse templates' }))
  )
  await page.keyboard.press('Escape')
  await sleep(400)
  await click(THREADS.lockfile)
  await click(/^Bots$/)
  await away()
  await sleep(500)
  check(
    'folded, the bots are faces in one line',
    new Set(
      await blood
        .getByRole('button', { name: /^(Disk|Triage|Release)/ })
        .evaluateAll((all) => all.map((each) => each.style.top))
    ).size === 1
  )
  await shot('studio-bots-folded')
  await click('Release manager')
  await sleep(2000)
  check(
    'a face opens its bot',
    (await page.locator('[data-studio-bar]').innerText()).includes('Release manager')
  )
  await click(/^Bots$/)
  await click(THREADS.lockfile)

  // Size
  const from = start.panel.x + start.panel.width
  await page.mouse.move(from, 500)
  await page.mouse.down()
  await page.mouse.move(from + 90, 500, { steps: 6 })
  await sleep(300)
  const during = await measure()
  check('the content follows while dragging', inPlace(during), shape(during))
  await page.mouse.up()
  await away()
  await sleep(600)
  const wide = await measure()
  check(
    'the right edge resizes it',
    inPlace(wide) && near(wide.panel.width, start.panel.width + 90),
    `${start.panel.width} to ${wide.panel.width}`
  )
  await shot('studio-wide')
  await page.mouse.move(wide.panel.x + wide.panel.width, 500)
  await page.mouse.down()
  await page.mouse.move(from, 500, { steps: 6 })
  await page.mouse.up()
  await sleep(500)

  // Hidden
  const toggle = page.getByRole('button', { name: 'Toggle sidebar' }).first()
  await toggle.click()
  await away()
  await sleep(700)
  const hidden = await measure()
  check('hidden, the content takes its place', near(hidden.content.x, 8), shape(hidden))
  await shot('studio-hidden')
  await page.keyboard.press('ControlOrMeta+b')
  await sleep(900)
  check('the shortcut brings it back', inPlace(await measure()))
  await page.keyboard.press('ControlOrMeta+b')
  await sleep(700)
  check('and hides it', near((await measure()).content.x, 8))
  await toggle.click()
  await sleep(700)

  // The setting
  await page.getByRole('button', { name: 'Settings', exact: true }).last().click()
  await page.getByText('Appearance', { exact: true }).first().click()
  await page.getByText('Theme', { exact: true }).first().waitFor({ timeout: 8000 })
  check('Settings offers no other look', (await page.getByText('Window look').count()) === 0)
  await shot('studio-settings')
  await page.getByRole('button', { name: 'Back to app' }).click()
  await blood.waitFor({ timeout: 8000 })

  // Orca's own sidebar
  await set({ experimentalBloodSidebar: false })
  check(
    "with Blood off, Orca's own sidebar is there",
    (await blood.count()) === 0 &&
      (await look()) === null &&
      (await page.locator('#workspace-list-region').getByText('storefront').count()) > 0
  )
  await shot('orca')
  await set({ experimentalBloodSidebar: true })
  check('and back on, Studio is', (await look()) === 'studio' && (await blood.count()) === 1)

  // Choices that must hold
  await set({ unifiedSidebarView: { threadRows: 'detailed' } })
  const tall = await blood
    .locator('[data-thread-target]')
    .evaluateAll((all) => all.map((each) => each.clientHeight))
  check(
    'a chosen detailed view stays',
    tall.length > 0 && tall.every((each) => each > 40),
    tall.join()
  )
  await set({ unifiedSidebarView: {}, showBotsSection: false })
  const search = await button('Search').boundingBox()
  const options2 = await button('Thread options').boundingBox()
  check(
    'with the Bots section off, no empty strip',
    (await bots().count()) === 0 && options2.y - search.y - search.height < 24,
    `${Math.round(options2.y - search.y - search.height)} px under Search`
  )
  await shot('studio-bots-off')
} catch (error) {
  check('no surprise', false, String(error).slice(0, 600))
  await run?.page.screenshot({ path: join(pictures, 'failure.png') }).catch(() => {})
  writeFileSync(join(pictures, 'failure.log'), run?.log() ?? '')
} finally {
  await run?.stop()
  screen.kill('SIGKILL')
}
const failed = results.filter(({ ok }) => !ok).length
console.log(`${results.length - failed} of ${results.length} ok`)
process.exit(failed ? 1 : 0)
