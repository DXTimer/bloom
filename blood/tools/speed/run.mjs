// The speed test: Orca's React sidebar (A) against the Blood copy (B), and an empty page in A's engine.
//   node blood/tools/speed/run.mjs DIR OUT.jsonl [start,actions,idle]    DIR is setup.sh's; Blood's is ~/.cache/orca-blood
// Both run as real windows, get the same input events, and are timed from outside. Linux uses a private virtual display.
// macOS uses the real screen, mouse and keyboard, so leave the Mac alone; cold starts need ORCA_SPEED_PURGE=1 and a
// recent `sudo -v`, because only root may empty its disk cache.
import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
const RUNS = 5
const SAMPLES = 30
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
const driver = spawn(`${dir}/driver`, { env, stdio: ['pipe', 'pipe', 'inherit'] })
const lines = readline.createInterface({ input: driver.stdout })[Symbol.asyncIterator]()
const ask = async (command) => {
  driver.stdin.write(`${command}\n`)
  const { value, done } = await lines.next()
  if (done) {
    throw new Error(`the driver stopped at: ${command}`)
  }
  return JSON.parse(value)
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
// The Linux font setup finds Geist by name; a Mac needs the file.
const bloodFont = mac ? ` --fonts ${repo}/src/renderer/src/assets/fonts/Geist-Variable.woff2` : ''
const electron = (page, query) =>
  `${electronProgram} --user-data-dir=${dir}/user-data ${dir}/app/main.cjs ${dir}/app/${page} ${query}`
const sidebar = process.env.ORCA_SPEED_SIDEBAR ?? `${dir}/sidebar`
const command = {
  A: (n, working = 0) => electron('index.html', `n=${n}&working=${working}`),
  B: (n, working = 0) =>
    `${sidebar} --bench --assets ${repo}/blood/assets --threads ${n} --working ${working}${bloodFont}`,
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
/** Waits until the rest of the machine is nearly idle; answers what it used, in cores. */
async function quiet() {
  for (let tries = 0; ; tries++) {
    const before = busyTicks()
    await sleep(300)
    const cores = (busyTicks() - before) / 100 / 0.3
    if (cores < (mac ? 1 : 0.5) || tries > 200) {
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

const save = (row) => appendFileSync(out, `${JSON.stringify(row)}\n`)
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
  const busy = await quiet()
  await ask(OUTSIDE)
  const start = await ask(`spawn ${command[side](n, working)}`)
  await ask('focus')
  return { busy, start }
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
  for (let round = 0; round < RUNS; round++) {
    for (const n of SIZES) {
      for (const side of sides(round)) {
        const { busy } = await open(side, n)
        const { pid } = await ask('pid')
        await ask('idle 2000')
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
          save({ test: 'scroll', ...row, ...(await ask(`stream 300 16.667 ${ticks} 20`)) })
        }
        await ask(OUTSIDE)
        await ask('idle 2000')
        save({ test: 'memory', when: 'used', ...row, ...(await memory(pid)) })
        await ask('kill')
      }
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

console.log(`load ${loadavg().map((each) => each.toFixed(2))}`)
for (const phase of phases.split(',')) {
  await { start: starts, actions, idle: idles }[phase]()
  console.log(`done: ${phase}`)
}
driver.stdin.end('quit\n')
process.exit(0)
