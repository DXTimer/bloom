// How often the sidebar redraws inside the whole app, in both layouts: with one spinner, and with nothing moving.
//   node blood/tools/app/spinner.mjs WORK_DIR DESK_TOOLS REDRAWS      (REDRAWS is redraws.c, built)
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { call, fill } from '../live/server.mjs'
import { startApp, virtualScreen } from './app.mjs'
import { childNamed, openDesk } from './desk.mjs'

const [dir, tools, redraws] = process.argv.slice(2, 5).map((each) => resolve(each))
const program = resolve(import.meta.dirname, '../../out/orca-sidebar')
const SECONDS = 10
const screen = await virtualScreen(`${process.env.HOME}/.cache/orca-blood/sysroot`)
const desk = await openDesk(tools, `${dir}-desk`)
const cpu = (pid) => {
  const fields = readFileSync(`/proc/${pid}/stat`, 'utf8')
    .replace(/^.*\) /, '')
    .split(' ')
  return (Number(fields[11]) + Number(fields[12])) / 100
}
const detached = async () => {
  const pid = childNamed(program)
  const before = cpu(pid)
  const count = execFileSync(redraws, [desk.windows(pid)[0], String(SECONDS * 1000)], {
    env: { ...process.env, DISPLAY: ':97' },
    encoding: 'utf8'
  })
  return `${Number(count) / SECONDS} redraws a second, ${(((cpu(pid) - before) / SECONDS) * 100).toFixed(1)}% of a core in its own process`
}
const attached = async (page) => {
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
  await sleep(SECONDS * 1000)
  return `${((await page.evaluate(() => globalThis.bloodDraws)) - before) / SECONDS} redraws a second`
}
let run
try {
  for (const layout of ['detached', 'attached']) {
    run = await startApp(`${dir}/${layout}`, {
      settings: {
        theme: 'dark',
        experimentalUnifiedSidebar: true,
        experimentalBloodSidebar: true,
        bloodSidebarLayout: layout
      },
      libs: process.env.LD_LIBRARY_PATH
    })
    await sleep(4000)
    const world = await fill(`${dir}/${layout}`, run.data)
    await sleep(8000)
    const count = () => (layout === 'detached' ? detached() : attached(run.page))
    console.log(`${layout}, one spinner: ${await count()}`)
    await call(run.data, 'terminal.send', { terminal: world.terminals.totals, text: 'done\r' })
    await sleep(6000)
    console.log(`${layout}, nothing moving: ${await count()}`)
    await run.stop()
    run = null
  }
} finally {
  await run?.stop()
  desk.close()
  screen.kill()
}
process.exit(0)
