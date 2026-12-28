// Renders the React original in headless Chromium: screenshots at 2x and every measured box as .tsv.
//   pnpm exec vite --config config/vite.fixtures.config.ts --port 5199 --host 127.0.0.1
//   node blood/tools/render-original.mjs OUT_DIR
import { createRequire } from 'node:module'
import fs from 'node:fs'
const r = createRequire(new URL('../../package.json', import.meta.url))
let pw
for (const n of ['playwright-core', 'playwright', '@playwright/test']) {
  try {
    pw = r(n)
    break
  } catch {}
}
const base = 'http://127.0.0.1:5199/fixtures.html?worker=1',
  out = process.argv[2]
const b = await pw.chromium.launch({ headless: true })
const c = await b.newContext({
  viewport: { width: 1280, height: 1200 },
  deviceScaleFactor: 2,
  locale: 'en-US'
})
const p = await c.newPage()
p.on('pageerror', (e) => console.log('ERR', e.message))
await p.goto(base)
await p.waitForFunction(() => Boolean(window.__orcaComponentFixtureHost), undefined, {
  timeout: 60000
})
const render = async (id, theme) => {
  await p.mouse.move(1200, 1190)
  await p.evaluate(([i, t]) => window.__orcaComponentFixtureHost.render(i, t), [id, theme])
  await p.waitForFunction(
    () => ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? ''),
    undefined,
    { timeout: 60000 }
  )
  await p.waitForTimeout(700)
}
const root = () => p.locator('#component-fixture-frame .bg-worktree-sidebar').first()
const shot = async (n) => {
  await root().screenshot({ path: `${out}/${n}.png`, animations: 'disabled' })
}
const dump = async (n) => {
  const d = await root().evaluate((el) => {
    const o = el.getBoundingClientRect()
    const L = []
    const px = (v) => Math.round(v * 100) / 100
    for (const e of el.querySelectorAll('*')) {
      const q = e.getBoundingClientRect()
      if (!q.width || !q.height) {
        continue
      }
      const s = getComputedStyle(e)
      const txt = [...e.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join('')
        .trim()
      const bg = s.backgroundColor !== 'rgba(0, 0, 0, 0)' ? s.backgroundColor : ''
      if (!txt && !bg && e.tagName !== 'svg' && e.tagName !== 'IMG') {
        continue
      }
      L.push(
        [
          e.tagName.toLowerCase(),
          px(q.x - o.x),
          px(q.y - o.y),
          px(q.width),
          px(q.height),
          txt.slice(0, 50),
          txt
            ? `${s.fontSize}/${s.lineHeight} w${s.fontWeight} ls${s.letterSpacing} ${s.color} op${s.opacity}`
            : e.tagName === 'svg'
              ? `${s.color} ${e.getAttribute('class')?.match(/lucide-[\w-]+/)?.[0] ?? ''} sw${s.strokeWidth} op${s.opacity}`
              : '',
          bg && `bg ${bg} r${s.borderRadius}`
        ].join('\t')
      )
    }
    return `${o.width}x${o.height}\n${L.join('\n')}`
  })
  fs.writeFileSync(`${out}/${n}.tsv`, d)
}
const F = 'sidebar/chrome/UnifiedNewButton:',
  T = 'sidebar/threads/unified/UnifiedThreadList:'
await render(`${F}threads`, 'dark')
await shot('compact-dark')
await dump('compact-dark')
const row = p
  .locator('[data-thread-list-row="launch-guide"], [data-thread-list-row*="guide"]')
  .first()
console.log('guide rows', await row.count())
if (await row.count()) {
  await row.hover()
  await p.waitForTimeout(220)
  await shot('compact-dark-hover')
  await dump('compact-dark-hover')
}
await p.mouse.move(1200, 1190)
await p.waitForTimeout(400)
await render(`${F}threadsFolded`, 'dark')
await shot('folded-dark')
await dump('folded-dark')
await render(`${F}botsOpen`, 'dark')
await shot('bots-dark')
await dump('bots-dark')
await render(`${T}byProject`, 'dark')
await shot('detailed-dark')
await dump('detailed-dark')
await render(`${T}folded`, 'dark')
await shot('detailed-folded-dark')
await dump('detailed-folded-dark')
await render(`${F}threads`, 'dark')
const click = async (t) => {
  await root().getByText(t, { exact: true }).first().click()
  await p.waitForTimeout(300)
}
await click('Show more')
await click('Done')
await p.mouse.move(1200, 1190)
await p.waitForTimeout(400)
console.log(
  await root()
    .locator('[data-unified-thread-list]')
    .evaluate((e) => {
      const all = [e, ...e.querySelectorAll('*')]
      let n = e
      while (n && n.scrollHeight <= n.clientHeight + 1) {
        n = n.parentElement
      }
      const t =
        all.find(
          (x) =>
            x.scrollHeight > x.clientHeight + 40 &&
            getComputedStyle(x).overflowY !== 'hidden' &&
            getComputedStyle(x).overflowY !== 'visible'
        ) ?? n
      t.scrollTop = 100
      return [t.scrollTop, t.scrollHeight, t.clientHeight].join()
    })
)
await p.waitForTimeout(500)
await shot('scrolled-dark')
await render(`${F}threads`, 'dark')
await click('orca')
await click('storefront')
await p.mouse.move(1200, 1190)
await p.waitForTimeout(400)
await shot('projects-folded-dark')
await b.close()
