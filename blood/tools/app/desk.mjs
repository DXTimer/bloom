// Eyes and hands for the private screen: a window manager, a real pointer and pictures of the whole desktop.
// TOOLS holds unpacked openbox, xdotool and x11-apps packages (see desk.sh).
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { crc32, deflateSync } from 'node:zlib'

const chunk = (type, body) => {
  const text = Buffer.concat([Buffer.from(type), body])
  const out = Buffer.alloc(8)
  out.writeUInt32BE(body.length, 0)
  out.writeUInt32BE(crc32(text), 4)
  return Buffer.concat([out.subarray(0, 4), text, out.subarray(4)])
}

/** An X window dump, 32 bits per pixel, as a PNG. */
function png(dump, crop) {
  const head = (i) => dump.readUInt32BE(i * 4)
  const [size, fullWidth, fullHeight, stride, colours] = [
    head(0),
    head(4),
    head(5),
    head(12),
    head(19)
  ]
  const { x, y, width, height } = crop ?? { x: 0, y: 0, width: fullWidth, height: fullHeight }
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let row = 0; row < height; row++) {
    let from = size + colours * 12 + (y + row) * stride + x * 4
    let to = row * (width * 3 + 1) + 1
    for (let column = 0; column < width; column++, from += 4, to += 3) {
      rows[to] = dump[from + 2]
      rows[to + 1] = dump[from + 1]
      rows[to + 2] = dump[from]
    }
  }
  const info = Buffer.alloc(13)
  info.writeUInt32BE(width, 0)
  info.writeUInt32BE(height, 4)
  info.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', info),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

export async function openDesk(tools, home, screen = ':97') {
  const env = {
    PATH: `${tools}/usr/bin:/usr/bin:/bin`,
    LD_LIBRARY_PATH: `${tools}/usr/lib/x86_64-linux-gnu:${process.env.LD_LIBRARY_PATH}`,
    DISPLAY: screen,
    HOME: home,
    XDG_DATA_DIRS: `${tools}/usr/share`,
    XDG_CONFIG_DIRS: `${tools}/etc/xdg`,
    FONTCONFIG_FILE: process.env.FONTCONFIG_FILE ?? ''
  }
  mkdirSync(home, { recursive: true })
  const manager = spawn('openbox', ['--sm-disable'], { env, stdio: 'ignore' })
  await sleep(1000)
  if (manager.exitCode !== null) {
    throw new Error('the window manager did not start')
  }
  const run = (name, ...args) =>
    execFileSync(name, args.map(String), {
      env,
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64_000_000
    })
  const xdo = (...args) => {
    try {
      return run('xdotool', ...args)
        .toString()
        .trim()
    } catch {
      return ''
    }
  }
  const box = (id) => {
    const at = Object.fromEntries(
      xdo('getwindowgeometry', '--shell', id)
        .split('\n')
        .map((line) => line.split('='))
    )
    return { x: Number(at.X), y: Number(at.Y), width: Number(at.WIDTH), height: Number(at.HEIGHT) }
  }
  return {
    xdo,
    box,
    /** The windows on show that belong to one process. */
    windows: (pid) =>
      xdo('search', '--onlyvisible', '--pid', pid)
        .split('\n')
        .filter((id) => id && box(id).width > 100),
    front: () => xdo('getactivewindow'),
    /** Everything on the screen, bottom first. */
    stack: () => xdo('search', '--onlyvisible', '--name', '.').split('\n'),
    async click(x, y, button = 1) {
      xdo('mousemove', Math.round(x), Math.round(y))
      await sleep(120)
      xdo('click', button)
    },
    move: (x, y) => xdo('mousemove', Math.round(x), Math.round(y)),
    shot: (file, crop) => writeFileSync(file, png(run('xwd', '-silent', '-root'), crop)),
    close: () => manager.kill()
  }
}

export const childNamed = (name) => {
  for (const line of execFileSync('ps', ['-axo', 'pid=,ppid=,command='], {
    encoding: 'utf8'
  }).split('\n')) {
    const [, pid, , command] = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)/) ?? []
    if (command === name) {
      return Number(pid)
    }
  }
  return null
}
export const toolsAt = (root) => join(root, 'root')
