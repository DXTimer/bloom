import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, screen, type BrowserWindow, type Rectangle } from 'electron'

const WIDTH = 300
const GAP = 8

/** AppKit counts from the bottom of the main screen, Electron and X11 from the top. */
function flipped(area: Rectangle): Rectangle {
  return process.platform === 'darwin'
    ? { ...area, y: screen.getPrimaryDisplay().bounds.height - area.y - area.height }
    : area
}
export const toBloodPlace = flipped
export const fromBloodPlace = flipped

const savedFile = (): string => join(app.getPath('userData'), 'blood-sidebar-window.json')

export function savePlace(place: Rectangle): void {
  try {
    writeFileSync(savedFile(), JSON.stringify(place))
  } catch (error) {
    console.warn('[blood-sidebar] could not save the window position', error)
  }
}

function savedPlace(): Rectangle | null {
  try {
    const { x, y, width, height } = JSON.parse(readFileSync(savedFile(), 'utf8'))
    if (![x, y, width, height].every(Number.isFinite) || width < 200 || height < 200) {
      return null
    }
    const { workArea } = screen.getDisplayMatching({ x, y, width, height })
    const inView =
      x + width > workArea.x + 60 &&
      x < workArea.x + workArea.width - 60 &&
      y >= workArea.y - 40 &&
      y < workArea.y + workArea.height - 60
    return inView ? { x, y, width, height } : null
  } catch {
    return null
  }
}

/** Where it was, or else left of the Orca window, which gives way when there is no room. */
export function placeBeside(orca: BrowserWindow): Rectangle {
  const saved = savedPlace()
  if (saved) {
    return saved
  }
  const area = screen.getDisplayMatching(orca.getBounds()).workArea
  if (orca.isMaximized()) {
    orca.unmaximize()
    orca.setBounds(area)
  }
  const { x, y, width, height } = orca.getBounds()
  const left = Math.max(area.x, x - WIDTH - GAP)
  const orcaLeft = left + WIDTH + GAP
  if (orcaLeft > x) {
    orca.setBounds({
      x: orcaLeft,
      y,
      width: Math.min(width, area.x + area.width - orcaLeft),
      height
    })
  }
  return { x: left, y, width: WIDTH, height }
}
