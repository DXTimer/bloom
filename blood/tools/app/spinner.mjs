// React and Blood in one build of the whole app, with the same threads: what each costs with one spinner and with
// nothing moving. Linux only; a server without a graphics card draws on the processor, so compare, do not quote.
//   node blood/tools/app/spinner.mjs WORK_DIR
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { call, fill } from '../live/server.mjs'
import { startApp, virtualScreen } from './app.mjs'

const dir = resolve(process.argv[2])
const SECONDS = 10
const SIDES = {
  react: { experimentalBloodSidebar: false },
  floating: { experimentalBloodSidebar: true, bloodSidebarLayout: 'floating' },
  attached: { experimentalBloodSidebar: true, bloodSidebarLayout: 'attached' }
}
const screen = await virtualScreen(`${process.env.HOME}/.cache/orca-blood/sysroot`)
/** All of the app's own processes together, the way Electron counts them. */
const cost = (app) =>
  app.evaluate(({ app }) => {
    const all = app.getAppMetrics()
    return {
      cpu: all.reduce((sum, { cpu }) => sum + cpu.cumulativeCPUUsage, 0),
      memory: all.reduce((sum, { memory }) => sum + memory.workingSetSize, 0) / 1024
    }
  })
const measure = async ({ app, page }) => {
  await page.evaluate(() => {
    if (globalThis.bloodDraws !== undefined) {
      return
    }
    globalThis.bloodDraws = 0
    const clear = CanvasRenderingContext2D.prototype.clearRect
    CanvasRenderingContext2D.prototype.clearRect = function (...box) {
      if (this.canvas.closest?.('[data-blood-sidebar]')) {
        globalThis.bloodDraws++
      }
      return clear.apply(this, box)
    }
  })
  const before = await page.evaluate(() => globalThis.bloodDraws)
  const start = await cost(app)
  await sleep(SECONDS * 1000)
  const end = await cost(app)
  const draws = (await page.evaluate(() => globalThis.bloodDraws)) - before
  return `${(((end.cpu - start.cpu) / SECONDS) * 100).toFixed(1)}% of a core, ${Math.round(end.memory)} MB, ${draws / SECONDS} Blood redraws a second`
}
let run
try {
  for (const [layout, settings] of Object.entries(SIDES)) {
    run = await startApp(`${dir}/${layout}`, {
      settings: {
        theme: 'dark',
        experimentalUnifiedSidebar: true,
        unifiedSidebarView: { workspaces: false, threadRows: 'compact' },
        ...settings
      },
      libs: process.env.LD_LIBRARY_PATH
    })
    await sleep(4000)
    const world = await fill(`${dir}/${layout}`, run.data)
    await sleep(8000)
    console.log(`${layout}, one spinner: ${await measure(run)}`)
    await call(run.data, 'terminal.send', { terminal: world.terminals.totals, text: 'done\r' })
    await sleep(6000)
    console.log(`${layout}, nothing moving: ${await measure(run)}`)
    await run.stop()
    run = null
  }
} finally {
  await run?.stop()
  screen.kill()
}
process.exit(0)
