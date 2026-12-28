import { chmodSync, existsSync, rmSync } from 'node:fs'
import { createServer, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { app, type BrowserWindow } from 'electron'
import { spawnProcess } from '@orca/process-host'
import type { BloodWindowMenu, BloodWindowNews } from '#shared/blood-sidebar/blood-sidebar-window'
import { safelyFocusApp, safelyRevealWindow } from '../window/activation/focus-existing-window'
import { fromBloodPlace, placeBeside, savePlace, toBloodPlace } from './blood-window-place'

const FONT = 'Geist-Variable.woff2'
// The traffic lights sit over the sidebar's own top edge.
const MAC_BUTTONS = 34
/** Clicks that move the person on to the Orca window; `leaves` in detached/run.blood. */
const LEAVES = new Set([1, 8, 9, 11, 13, 14])

function parts(): { program: string; assets: string; font: string } {
  const root = app.isPackaged
    ? join(process.resourcesPath, 'blood-sidebar')
    : join(app.getAppPath(), 'blood')
  const built = app.isPackaged ? root : join(root, 'out')
  return {
    program: join(built, 'orca-sidebar'),
    assets: join(root, 'assets'),
    font: app.isPackaged
      ? join(root, FONT)
      : join(app.getAppPath(), 'src/renderer/src/assets/fonts', FONT)
  }
}

export const bloodWindowAvailable = (): boolean =>
  process.platform !== 'win32' && existsSync(parts().program)

/** The native Blood sidebar as a child of Orca, talking over a private socket that only it can join. */
export class BloodWindow {
  private child: ReturnType<typeof spawnProcess> | null = null
  private socket: Socket | null = null
  private server: Server | null = null
  private latestFeed: string | null = null
  private closing = false
  private unwatch = (): void => {}

  constructor(private readonly tell: (news: BloodWindowNews) => void) {}

  open(orca: BrowserWindow): void {
    if (this.child) {
      this.send({ kind: 'show' })
      return
    }
    this.closing = false
    const place = placeBeside(orca)
    const path = join(tmpdir(), `orca-blood-${process.pid}-${randomUUID().slice(0, 8)}.sock`)
    const server = createServer((socket) => {
      // One guest only; the name is gone before anyone else could use it.
      server.close()
      rmSync(path, { force: true })
      this.join(socket, orca)
    })
    this.server = server
    server.on('error', (error) => this.fail(error))
    server.listen(path, () => {
      if (this.server === server) {
        chmodSync(path, 0o600)
        this.start(path, place)
      }
    })
    this.watch(orca)
  }

  private start(path: string, place: Electron.Rectangle): void {
    const { program, assets, font } = parts()
    const at = toBloodPlace(place)
    const child = spawnProcess({
      program,
      args: [
        '--feed',
        path,
        '--assets',
        assets,
        '--size',
        `${place.width}x${place.height}`,
        '--at',
        `${at.x},${at.y}`,
        ...(existsSync(font) ? ['--fonts', font] : []),
        ...(process.platform === 'darwin' ? ['--top', String(MAC_BUTTONS)] : [])
      ],
      stdio: ['ignore', 'ignore', 'inherit']
    })
    this.child = child
    child.on('error', (error) => this.fail(error))
    child.on('exit', (code) => {
      if (this.child === child) {
        this.fail(new Error(`it stopped with code ${code}`))
      }
    })
  }

  private join(socket: Socket, orca: BrowserWindow): void {
    this.socket = socket
    let text = ''
    socket.setEncoding('utf8')
    socket.on('error', () => {})
    socket.on('data', (chunk) => {
      text += chunk
      const lines = text.split('\n')
      text = lines.pop() ?? ''
      for (const line of lines) {
        this.hear(JSON.parse(line), orca)
      }
    })
    if (this.latestFeed) {
      socket.write(this.latestFeed)
    }
  }

  private hear(news: Record<string, unknown>, orca: BrowserWindow): void {
    if (typeof news.told === 'number') {
      const what = news.told
      if (LEAVES.has(what)) {
        this.reveal(orca)
      }
      this.tell({
        kind: 'told',
        what,
        at: Number(news.at),
        x: Number(news.x),
        y: Number(news.y)
      })
    } else if (Array.isArray(news.place)) {
      const [x, y, width, height] = news.place.map(Number)
      savePlace(fromBloodPlace({ x, y, width, height }))
    } else if (news.focus && !orca.isDestroyed() && orca.isVisible()) {
      orca.moveTop()
    } else if (news.closed) {
      this.close()
      this.tell({ kind: 'closed' })
    }
  }

  private watch(orca: BrowserWindow): void {
    const raise = (): void => this.send({ kind: 'raise' })
    const hide = (): void => this.send({ kind: 'hide' })
    const show = (): void => this.send({ kind: 'show' })
    const close = (): void => this.close()
    orca.on('focus', raise)
    orca.on('minimize', hide)
    orca.on('hide', hide)
    orca.on('restore', show)
    orca.on('show', show)
    orca.on('closed', close)
    this.unwatch = () => {
      if (orca.isDestroyed()) {
        return
      }
      orca.off('focus', raise)
      orca.off('minimize', hide)
      orca.off('hide', hide)
      orca.off('restore', show)
      orca.off('show', show)
      orca.off('closed', close)
    }
  }

  private send(message: object): void {
    this.socket?.write(`${JSON.stringify(message)}\n`)
  }

  /** `feed` is one line of JSON from the Orca window. */
  feed(feed: string): void {
    this.latestFeed = `${feed}\n`
    this.socket?.write(this.latestFeed)
  }

  reveal(orca: BrowserWindow): void {
    // On a Mac the app in front has to hand its place over.
    this.send({ kind: 'yield' })
    safelyFocusApp(app)
    safelyRevealWindow(orca)
  }

  menu(menu: BloodWindowMenu): void {
    this.send({ kind: 'menu', ...menu })
  }

  private fail(error: unknown): void {
    if (this.closing) {
      return
    }
    console.error('[blood-sidebar] the sidebar window failed', error)
    this.close()
    this.tell({ kind: 'failed' })
  }

  close(): void {
    this.closing = true
    this.unwatch()
    this.unwatch = () => {}
    const { child } = this
    this.child = null
    this.socket?.end()
    this.socket = null
    this.server?.close()
    this.server = null
    child?.kill('SIGTERM')
  }
}
