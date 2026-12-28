// The speed test: Orca's React sidebar (A) against the Blood copy (B), and an empty page in A's engine.
//   node blood/tools/speed/run.mjs DIR OUT.jsonl [start,actions,idle]    DIR is setup.sh's; Blood's is ~/.cache/orca-blood
// macOS only: `check` tries each kind of input once on both sides; `gpu`, on its own, samples the graphics card.
// Both run as real windows, get the same input events, and are timed from outside. Linux uses a private virtual display.
// macOS uses the real screen, mouse and keyboard, so leave the Mac alone; cold starts need ORCA_SPEED_PURGE=1 and a
// recent `sudo -v`, because only root may empty its disk cache.
import { execFileSync, spawn } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { cpus, homedir, loadavg } from 'node:os'
import { resolve } from 'node:path'
import readline from 'node:readline'
import { setTimeout as sleep } from 'node:timers/promises'

const [dirArg, out, phases = 'start,actions,idle'] = process.argv.slice(2)
const dir = resolve(dirArg)
const blood = process.env.ORCA_BLOOD_DIR ?? `${homedir()}/.cache/orca-blood`
const repo = resolve(import.meta.dirname, '../../..')
const SIZES = [10, 100, 1000, 5000]
const START_RUNS = 20
// ORCA_SPEED_SHORT=1: fewer repeats and shorter waits for `actions` and `gpu`, the same for both sides, about 15 minutes.
const short = process.env.ORCA_SPEED_SHORT === '1'
const RUNS = short ? 3 : 5
const SAMPLES = short ? 12 : 30
const ACTION_SIZES = short ? [1000, 100, 5000] : SIZES
const SETTLE = short ? 1000 : 2000
const STREAM_STEPS = short ? 200 : 300
const GPU_SAMPLES = short ? { none: 5, open: 10 } : { none: 20, open: 20 }
const ACTIONS_MAX_MS = short ? 10 * 60_000 : Infinity
const display = ':78'
const libs = `${dir}/sysroot/usr/lib/x86_64-linux-gnu`
const bloodLibs = `${blood}/sysroot/usr/lib/x86_64-linux-gnu`
const mac = process.platform === 'darwin'
const purge = mac && process.env.ORCA_SPEED_PURGE === '1'
const linuxEnv = {
  HOME: homedir(),
  PATH: '/usr/bin:/bin',
  LANG: 'en_US.UTF-8',
  DISPLAY: display,
  LD_LIBRARY_PATH: `${libs}:${bloodLibs}:${blood}/sysroot/usr/lib/llvm-19/lib:${blood}/wgpu/lib`,
  FONTCONFIG_FILE: `${blood}/fonts.conf`,
  VK_DRIVER_FILES: `${blood}/lvp.json`,
  MESA_SHADER_CACHE_DIR: `${dir}/mesa-cache`
}

const env = mac
  ? { HOME: homedir(), PATH: '/usr/bin:/bin', LANG: 'en_US.UTF-8', TMPDIR: process.env.TMPDIR }
  : linuxEnv

// Xvfb wants xkbcomp in /usr/bin, so it gets a private view of /usr with our files on top.
function virtualDisplay() {
  writeFileSync(
    `${dir}/xvfb.sh`,
    `mount -t overlay overlay -o lowerdir=${dir}/sysroot/usr:/usr /usr && exec Xvfb ${display} -screen 0 1400x1300x24 -nolisten tcp -noreset\n`
  )
  return spawn('unshare', ['-rm', 'bash', `${dir}/xvfb.sh`], { stdio: 'ignore', env })
}
const screen = mac ? null : virtualDisplay()
await sleep(1500)
// Watching the screen uses the graphics card too, so that part goes without.
const blind = phases === 'gpu'
const driver = spawn(`${dir}/driver`, blind ? ['--blind'] : [], {
  env,
  stdio: ['pipe', 'pipe', 'inherit']
})
console.log(`driver pid ${driver.pid}`)
const lines = readline.createInterface({ input: driver.stdout })[Symbol.asyncIterator]()
const ask = async (command) => {
  driver.stdin.write(`${command}\n`)
  const { value, done } = await lines.next()
  if (done) {
    throw new Error(`the driver stopped at: ${command}`)
  }
  const answer = JSON.parse(value)
  if (answer.error) {
    throw new Error(`${answer.error}, at: ${command}`)
  }
  return answer
}
const stop = () => {
  driver.kill()
  screen?.kill()
}
process.on('exit', stop)
process.on('SIGINT', () => process.exit(1))
process.on('SIGTERM', () => process.exit(1))

const electronProgram = mac
  ? `${dir}/electron/Electron.app/Contents/MacOS/Electron`
  : `${dir}/electron/electron --no-sandbox --force-device-scale-factor=2`
// The Linux font setup finds Geist by name; a Mac needs files.
const bloodFont = mac ? ` --fonts ${repo}/blood/assets/fonts/` : ''
// macOS zooms a new window in over 0.2 s. Blood's opens with its content and Electron's before it, so only Blood's start
// would include that. This turns it off for both programs and nothing else.
const still = mac ? ' -NSAutomaticWindowAnimationsEnabled NO' : ''
const electron = (page, query) =>
  `${electronProgram} --user-data-dir=${dir}/user-data ${dir}/app/main.cjs${still} ${dir}/app/${page} ${query}`
const sidebar = process.env.ORCA_SPEED_SIDEBAR ?? `${dir}/sidebar`
const command = {
  A: (n, working = 0) => electron('index.html', `n=${n}&working=${working}`),
  B: (n, working = 0) =>
    `${sidebar} --bench --assets ${repo}/blood/assets --threads ${n} --working ${working}${bloodFont}${still}`,
  empty: () => electron('empty.html', 'x=1')
}
const files = [
  `${dir}/electron`,
  `${dir}/app`,
  libs,
  sidebar,
  `${repo}/blood/assets`,
  `${repo}/src/renderer/src/assets/fonts`,
  bloodLibs,
  `${blood}/sysroot/usr/lib/llvm-19/lib`,
  `${blood}/sysroot/usr/share/fonts`,
  `${blood}/wgpu/lib`
].join(' ')

const busyTicks = () => {
  if (mac) {
    const ms = cpus().map(({ times }) => times.user + times.nice + times.sys + times.irq)
    return ms.reduce((sum, each) => sum + each, 0) / 10
  }
  const [user, nice, system, , , irq, soft, steal] = readFileSync('/proc/stat', 'utf8')
    .split('\n')[0]
    .trim()
    .split(/\s+/)
    .slice(1)
    .map(Number)
  return user + nice + system + irq + soft + steal
}
async function busyNow() {
  const before = busyTicks()
  await sleep(300)
  return (busyTicks() - before) / 100 / 0.3
}
// A Mac in use is never quiet: its own services and open programs keep a few cores busy. There the limit is what it
// uses at the start of the test plus a bit, the same for both sides; each row says what it was.
let limit = 0.5
if (mac) {
  const usual = []
  for (let i = 0; i < 30; i++) {
    usual.push(await busyNow())
  }
  limit = Math.max(1, usual.toSorted((a, b) => a - b)[15] + 0.5)
  console.log(`the rest of this Mac may use ${limit.toFixed(1)} cores before each run`)
}
/** Waits until the rest of the machine is nearly idle; answers what it used, in cores. */
async function quiet() {
  for (let tries = 0; ; tries++) {
    const cores = await busyNow()
    if (cores < limit || tries > (mac ? 50 : 200)) {
      return Number(cores.toFixed(2))
    }
  }
}

/** PSS on Linux; on macOS Activity Monitor's figure, which also holds the program's graphics memory. */
async function memory(root) {
  if (mac) {
    return ask('memory')
  }
  const parent = new Map()
  for (const pid of readdirSync('/proc').filter((name) => /^\d+$/.test(name))) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
      parent.set(Number(pid), Number(stat.slice(stat.lastIndexOf(')') + 4).split(' ')[0]))
    } catch {}
  }
  const tree = [root]
  for (const pid of tree) {
    tree.push(...[...parent].filter(([, ppid]) => ppid === pid).map(([each]) => each))
  }
  let kb = 0
  for (const pid of tree) {
    kb += Number(/^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))?.[1] ?? 0)
  }
  return { mb: Number((kb / 1024).toFixed(1)), processes: tree.length }
}

// The short version can be interrupted and started again with the same file. A pair is one run of A and one of B under the
// same conditions; only whole pairs reach the file and count as done. OUT.partial has every sample, as it came.
let pair = null
const save = (row) => {
  const line = `${JSON.stringify(row)}\n`
  if (pair) {
    pair.push(line)
    appendFileSync(`${out}.partial`, line)
  } else {
    appendFileSync(out, line)
  }
}
const finished = new Set()
if (short && existsSync(out)) {
  for (const line of readFileSync(out, 'utf8').trim().split('\n').filter(Boolean)) {
    finished.add(JSON.parse(line).pair)
  }
}
/** Runs both sides, unless an earlier start already did. */
async function asPair(name, run) {
  if (!short) {
    return run()
  }
  if (finished.has(name)) {
    return
  }
  pair = []
  await run()
  appendFileSync(
    out,
    pair.map((line) => `${JSON.stringify({ pair: name, ...JSON.parse(line) })}\n`).join('')
  )
  pair = null
  console.log(`pair done: ${name}`)
}
const clearCaches = () => {
  for (const name of ['user-data', 'mesa-cache']) {
    rmSync(`${dir}/${name}`, { recursive: true, force: true })
  }
}
// ORCA_SPEED_SIDES=B measures the Blood copy alone, without Electron; ORCA_SPEED_SIDEBAR picks another build of it.
const SIDES = (process.env.ORCA_SPEED_SIDES ?? 'A,B').split(',')
const sides = (round) => (round % 2 ? SIDES.toReversed() : SIDES)
const OUTSIDE = 'move 700 1200'

async function open(side, n, working) {
  for (let refused = 0; ; refused++) {
    const busy = await quiet()
    await ask(OUTSIDE)
    const start = await ask(`${blind ? 'launch' : 'spawn'} ${command[side](n, working)}`)
    const { focused = true, why } = await ask('focus')
    if (focused) {
      console.log(
        `opened ${side} ${n} pid ${(await ask('pid')).pid} at ${new Date().toISOString()}`
      )
      return { busy, start }
    }
    // Someone used the Mac meanwhile. The run does not count.
    await ask('kill')
    console.log(`again: ${why} (${side}, ${n} threads)`)
    if (refused === 4) {
      throw new Error(why)
    }
  }
}

async function starts() {
  for (const kind of mac && !purge ? ['warm'] : ['cold', 'warm']) {
    clearCaches()
    if (kind === 'warm') {
      for (const side of ['A', 'B', 'empty', 'A', 'B', 'empty']) {
        await open(side, 100)
        await ask('kill')
      }
    }
    for (let round = 0; round < START_RUNS; round++) {
      const jobs = [...SIZES.flatMap((n) => sides(round).map((side) => [side, n])), ['empty', 0]]
      for (const [side, n] of round % 2 ? jobs.toReversed() : jobs) {
        let evicted
        if (kind === 'cold') {
          clearCaches()
          if (mac) {
            execFileSync('sudo', ['-n', 'purge'])
          } else {
            evicted = await ask(`evict ${files}`)
          }
        }
        const { busy, start } = await open(side, n)
        await ask('kill')
        save({ test: 'start', kind, side, n, round, busy, evicted, ...start })
      }
    }
  }
}

async function untilStill() {
  for (let i = 0; i < 120 && (await ask('idle 500')).redraws > 0; i++) {}
}

async function actions() {
  const begun = Date.now()
  for (let round = 0; round < RUNS; round++) {
    for (const [at, n] of ACTION_SIZES.entries()) {
      // Only between pairs, so both sides keep the same number of runs.
      if (Date.now() - begun > ACTIONS_MAX_MS) {
        console.log(`actions stopped for time before round ${round}, ${n} threads`)
        return
      }
      await asPair(`actions ${round} ${n}`, async () => {
        for (const side of sides(short ? round + at : round)) {
          const { busy } = await open(side, n)
          const { pid } = await ask('pid')
          await ask(`idle ${SETTLE}`)
          const row = { side, n, round, busy }
          save({ test: 'memory', when: 'start', ...row, ...(await memory(pid)) })
          await ask('key F8')
          await untilStill()
          const act = async (name, command) =>
            save({ test: 'action', name, ...row, ...(await ask(command)) })
          for (let i = 0; i < SAMPLES; i++) {
            await act('status', 'key F9')
          }
          await ask('move 300 355')
          for (let i = 0; i < SAMPLES; i++) {
            await act('hover', `move 300 ${355 + 60 * ((i + 1) % 5)}`)
          }
          for (let i = 0; i < SAMPLES; i++) {
            const y = 355 + 60 * (i % 5)
            await ask(`move 300 ${y}`)
            await act('select', `click 300 ${y}`)
          }
          await ask('move 200 296')
          for (let i = 0; i < SAMPLES; i++) {
            await act(i % 2 ? 'unfold' : 'fold', 'click 200 296')
          }
          // Ten threads fit without scrolling. On Linux a wheel click moves A 120 points and B 24; the Mac driver scrolls in points.
          if (n > 10) {
            const ticks = mac ? 120 : side === 'A' ? 1 : 5
            await ask('move 300 700')
            for (let i = 0; i < SAMPLES; i++) {
              await act('wheel', `wheel ${i % 20 < 10 ? ticks : -ticks}`)
            }
            save({
              test: 'scroll',
              ...row,
              ...(await ask(`stream ${STREAM_STEPS} 16.667 ${ticks} 20`))
            })
          }
          await ask(OUTSIDE)
          await ask(`idle ${SETTLE}`)
          save({ test: 'memory', when: 'used', ...row, ...(await memory(pid)) })
          await ask('kill')
        }
      })
    }
  }
}

async function idles() {
  for (let round = 0; round < RUNS; round++) {
    const jobs = [
      ...[100, 5000].flatMap((n) =>
        [0, 1].flatMap((w) => sides(round).map((side) => [side, n, w]))
      ),
      ...(SIDES.includes('A') ? [['empty', 0, 0]] : [])
    ]
    for (const [side, n, working] of jobs) {
      const { busy } = await open(side, n, working)
      const { pid } = await ask('pid')
      await ask('idle 2000')
      const row = { side, n, working, round, busy }
      save({ test: 'idle', ...row, ...(await ask('idle 5000')) })
      if (side === 'empty') {
        save({ test: 'memory', when: 'start', ...row, ...(await memory(pid)) })
      }
      await ask('kill')
    }
  }
}

/** One of each input on both sides, so a long run does not find out late that one never arrives. */
async function check() {
  for (const side of ['A', 'B']) {
    await open(side, 100)
    await ask('idle 2000')
    for (const each of [
      'key F8',
      'key F9',
      'move 300 355',
      'click 300 355',
      'click 200 296',
      'click 200 296',
      'move 300 700',
      'wheel 120'
    ]) {
      const answer = await ask(each)
      console.log(`check ${side} ${each}: ${JSON.stringify(answer)}`)
      if (!answer.redraws) {
        throw new Error(`${side} did not react to: ${each}`)
      }
      await untilStill()
    }
    await ask('kill')
  }
}

const gpuPercent = () => {
  const text = execFileSync('ioreg', ['-r', '-d', '1', '-c', 'IOAccelerator'], { encoding: 'utf8' })
  return Number(/"Device Utilization %"=(\d+)/.exec(text)[1])
}
async function sampleGpu(row, count) {
  const gpu = []
  for (let i = 0; i < count; i++) {
    await sleep(1000)
    gpu.push(gpuPercent())
  }
  save({ test: 'gpu', ...row, gpu })
}
/** The whole graphics card's use, with neither program open before each program. */
async function gpu() {
  for (let round = 0; round < RUNS; round++) {
    for (const working of [0, 1]) {
      await asPair(`gpu ${round} ${working}`, async () => {
        for (const side of sides(round)) {
          await sleep(short ? 2000 : 3000)
          await sampleGpu({ side: 'none', round, before: side, working }, GPU_SAMPLES.none)
          const { busy } = await open(side, 100, working)
          await sleep(short ? 2000 : 3000)
          await sampleGpu({ side, n: 100, working, round, busy }, GPU_SAMPLES.open)
          await ask('focus').then(
            ({ focused, why }) =>
              focused || console.log(`doubtful: ${why} (${side}, round ${round})`)
          )
          await ask('kill')
        }
      })
    }
  }
}

console.log(`load ${loadavg().map((each) => each.toFixed(2))}`)
for (const phase of phases.split(',')) {
  await { start: starts, actions, idle: idles, check, gpu }[phase]()
  console.log(`done: ${phase}`)
}
driver.stdin.end('quit\n')
process.exit(0)
