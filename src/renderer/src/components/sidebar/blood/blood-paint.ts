import type { BloodFrame } from './blood-surface'

// Record layouts: pkg/ui/web/js/abi.js in Blood 0.0.25.
const FACE_WEIGHT: Record<number, number> = { 1: 500, 2: 600, 3: 700, 16: 400, 17: 500, 18: 600 }
const LINE_HEIGHT = 20
const POINTS = 16
/** main.css sets this on everything; Blood only applies letter spacing on Android. */
const LETTER_SPACING = '0.01em'
const ELLIPSIS = '…'

export type BloodPainter = {
  context: CanvasRenderingContext2D
  fontFamily: string
  icons: ReadonlyMap<number, CanvasImageSource>
  /** Bots' pictures, by the number the feed gave them. */
  pictures: ReadonlyMap<number, CanvasImageSource>
}

type Rect = [x: number, y: number, w: number, h: number]
const rectAt = (view: DataView, at: number): Rect => [
  view.getFloat32(at, true),
  view.getFloat32(at + 4, true),
  view.getFloat32(at + 8, true),
  view.getFloat32(at + 12, true)
]

function half(view: DataView, at: number): number {
  const word = view.getUint16(at, true)
  const exponent = (word >> 10) & 0x1f
  const fraction = word & 0x3ff
  const size =
    exponent === 0 ? fraction * 2 ** -24 : (1024 + fraction) * 2 ** (Math.min(exponent, 30) - 25)
  return word & 0x8000 ? -size : size
}

/** Blood's colours are linear with alpha multiplied in; a canvas wants plain sRGB. */
function colorAt(view: DataView, at: number): string | null {
  const alpha = half(view, at + 6)
  if (alpha <= 0) {
    return null
  }
  const channel = (offset: number): number => {
    const linear = Math.min(1, Math.max(0, half(view, at + offset) / alpha))
    return Math.round(
      255 * (linear < 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055)
    )
  }
  return `rgb(${channel(0)} ${channel(2)} ${channel(4)} / ${Math.min(1, alpha)})`
}

/** What an item may be painted in, as numbers; two items with the same ones share a clip. */
type Clip = readonly number[]

function clipOf(frame: BloodFrame, view: DataView, at: number, slot: number | null): Clip {
  if (slot === null) {
    return rectAt(view, at + 16)
  }
  const from = slot * 32
  return from + 32 <= frame.clips.byteLength
    ? [...rectAt(frame.clips, from), ...rectAt(frame.clips, from + 16)]
    : []
}

function clipTo(context: CanvasRenderingContext2D, [x, y, w, h, ...radii]: Clip): void {
  if (!x && !y && !w && !h) {
    return
  }
  context.beginPath()
  if (radii.some(Boolean)) {
    context.roundRect(x, y, w, h, radii)
  } else {
    context.rect(x, y, w, h)
  }
  context.clip()
}

function paintQuad({ context }: BloodPainter, { quads }: BloodFrame, at: number): void {
  if (quads.getUint32(at + 32, true) !== 0) {
    return
  }
  const fill = colorAt(quads, at + 56)
  const line = half(quads, at + 48)
  const ink = line > 0 ? colorAt(quads, at + 64) : null
  const [x, y, w, h] = rectAt(quads, at)
  const radii = [0, 2, 4, 6].map((offset) => half(quads, at + 40 + offset))
  if (fill) {
    context.fillStyle = fill
    context.beginPath()
    context.roundRect(x, y, w, h, radii)
    context.fill()
  }
  if (ink) {
    // A stroke lies on both sides of its path, a border inside the box.
    const inset = line / 2
    context.strokeStyle = ink
    context.lineWidth = line
    context.beginPath()
    context.roundRect(
      x + inset,
      y + inset,
      w - line,
      h - line,
      radii.map((radius) => Math.max(0, radius - inset))
    )
    context.stroke()
  }
}

const drawings = new WeakMap<HTMLImageElement, Map<string, OffscreenCanvas>>()
/** An icon stands at few places between two pixels; past this a zoom or a resize left old ones. */
const MOST_DRAWINGS = 24

/** An SVG is drawn anew at every paint, so its pixels are kept for each place between two pixels. */
function drawingOf(
  image: HTMLImageElement,
  [w, h]: [number, number],
  [left, top]: [number, number]
): OffscreenCanvas {
  const kept = drawings.get(image) ?? new Map<string, OffscreenCanvas>()
  drawings.set(image, kept)
  const key = `${w} ${h} ${left} ${top}`
  let drawing = kept.get(key)
  if (!drawing) {
    if (kept.size >= MOST_DRAWINGS) {
      kept.clear()
    }
    drawing = new OffscreenCanvas(Math.ceil(w + left), Math.ceil(h + top))
    drawing.getContext('2d')?.drawImage(image, left, top, w, h)
    kept.set(key, drawing)
  }
  return drawing
}

function paintImage(
  { context, icons, pictures }: BloodPainter,
  { images }: BloodFrame,
  at: number,
  scale: number
): void {
  const id = images.getUint32(at + 56, true)
  const icon = icons.get(id - 1) ?? pictures.get(id)
  const alpha = half(images, at + 54)
  if (!icon || alpha <= 0) {
    return
  }
  const [x, y, w, h] = rectAt(images, at)
  if (w <= 0 || h <= 0) {
    return
  }
  context.globalAlpha = Math.min(1, alpha)
  if (icon instanceof HTMLImageElement) {
    const [left, top] = [Math.floor(x * scale), Math.floor(y * scale)]
    const part = (place: number, whole: number): number => Math.round((place - whole) * 8) / 8
    const drawing = drawingOf(
      icon,
      [w * scale, h * scale],
      [part(x * scale, left), part(y * scale, top)]
    )
    context.drawImage(
      drawing,
      left / scale,
      top / scale,
      drawing.width / scale,
      drawing.height / scale
    )
  } else {
    context.drawImage(icon, x, y, w, h)
  }
  context.globalAlpha = 1
}

export type BloodRing = { x: number; y: number; size: number; clip: Rect | null }

/** The working rings: the page turns these over the canvas, so a turn repaints nothing. */
export function readBloodRings({ strokes, clips, quads }: BloodFrame): BloodRing[] {
  const rings: BloodRing[] = []
  for (let at = 0; at < strokes.byteLength; at += 64) {
    const [x, y, start, end] = rectAt(strokes, at)
    // Each ring is a faint whole circle under a bright arc.
    if (strokes.getUint32(at + 60, true) !== 2 || end - start < 6) {
      continue
    }
    const size = Math.round(
      2 * (strokes.getFloat32(at + 16, true) + strokes.getFloat32(at + 24, true))
    )
    const slot = strokes.getUint32(at + 48, true) * 32
    const clip = slot + 32 <= clips.byteLength ? rectAt(clips, slot) : null
    const band = (strokes.getUint32(at + 56, true) >> 8) & 255
    rings.push({
      x,
      y,
      size,
      clip: clip?.some(Boolean) ? belowPinned(quads, clip, x, band) : null
    })
  }
  return rings
}

/** A pinned heading is painted over the rows; the ring's layer has to stop under it. */
function belowPinned(quads: DataView, clip: Rect, x: number, band: number): Rect {
  let [left, top, width, height] = clip
  for (let at = 0; at < quads.byteLength; at += 80) {
    const [qx, qy, qw, qh] = rectAt(quads, at)
    const over = ((quads.getUint32(at + 36, true) >> 8) & 255) > band
    if (over && qx <= x && qx + qw >= x && qy <= top + 1 && qy + qh > top && qh < 40) {
      height -= qy + qh - top
      top = qy + qh
    }
  }
  return [left, top, width, Math.max(0, height)]
}

function fit(context: CanvasRenderingContext2D, text: string, width: number): string {
  if (context.measureText(text).width <= width) {
    return text
  }
  let low = 0
  let high = text.length
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (context.measureText(text.slice(0, middle).trimEnd() + ELLIPSIS).width <= width) {
      low = middle
    } else {
      high = middle - 1
    }
  }
  return text.slice(0, low).trimEnd() + ELLIPSIS
}

/** Splits a title over the lines its box has room for, the last one cut short. */
function wrap(
  context: CanvasRenderingContext2D,
  text: string,
  width: number,
  lines: number
): string[] {
  const out: string[] = []
  let rest = text
  while (out.length < lines - 1 && context.measureText(rest).width > width) {
    const words = rest.split(' ')
    let count = words.length - 1
    while (count > 0 && context.measureText(words.slice(0, count).join(' ')).width > width) {
      count--
    }
    if (count === 0) {
      break
    }
    out.push(words.slice(0, count).join(' '))
    rest = words.slice(count).join(' ')
  }
  return [...out, fit(context, rest, width)]
}

const decoder = new TextDecoder()

type Setting = { lines: string[]; drop: number }
const settings = new Map<string, Setting>()
const MOST_SETTINGS = 2000

/** Measuring is most of the work of a text, so it is kept. Forget it when a font arrives. */
export const forgetBloodText = (): void => settings.clear()

/** Wants `font` set on the context. */
function settingOf(
  context: CanvasRenderingContext2D,
  font: string,
  words: string,
  w: number,
  h: number
): Setting {
  const key = `${font} ${w} ${h} ${words}`
  let setting = settings.get(key)
  if (!setting) {
    if (settings.size >= MOST_SETTINGS) {
      settings.clear()
    }
    const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText('')
    setting = {
      // A box Blood sized to the text itself is only its guess of the width.
      lines:
        h > 24 || w > 60
          ? wrap(context, words, w, Math.max(1, Math.round(h / LINE_HEIGHT)))
          : [words],
      // As the page centres a line: on the font's whole-pixel ascent and descent.
      drop: (Math.round(fontBoundingBoxAscent) - Math.round(fontBoundingBoxDescent)) / 2
    }
    settings.set(key, setting)
  }
  return setting
}

function paintRun({ context, fontFamily }: BloodPainter, frame: BloodFrame, at: number): void {
  const { runs, text } = frame
  const [x, y, w, h] = rectAt(runs, at)
  const size = runs.getUint16(at + 40, true) / POINTS
  const [red, green, blue, alpha] = [44, 45, 46, 47].map((offset) => runs.getUint8(at + offset))
  context.fillStyle = `rgb(${red} ${green} ${blue} / ${alpha / 255})`
  const font = `${FACE_WEIGHT[runs.getUint8(at + 42)] ?? 400} ${size}px ${fontFamily}`
  context.font = font
  context.letterSpacing = LETTER_SPACING
  // Places letters between pixels, as the page's own text is; else each one jumps to a whole pixel.
  context.textRendering = 'geometricPrecision'
  context.textBaseline = 'alphabetic'
  const words = decoder.decode(
    new Uint8Array(
      text.buffer,
      text.byteOffset + runs.getUint32(at + 32, true),
      runs.getUint32(at + 36, true)
    )
  )
  const side = runs.getUint8(at + 43) & 3
  context.textAlign = side === 1 ? 'center' : side === 2 ? 'right' : 'left'
  const { lines, drop } = settingOf(context, font, words, w, h)
  const top = y + h / 2 - ((lines.length - 1) * LINE_HEIGHT) / 2
  lines.forEach((line, index) =>
    context.fillText(line, x + (side * w) / 2, top + drop + index * LINE_HEIGHT)
  )
}

/** Paints a frame band by band, as Blood orders it: shapes, pictures, then text; the rings are not on it. */
export function paintBloodFrame(
  painter: BloodPainter,
  frame: BloodFrame,
  width: number,
  height: number,
  scale: number
): void {
  const { context } = painter
  const { quads, images, runs } = frame
  type Item = { band: number; clip: Clip; paint: () => void }
  const items: Item[] = []
  const slotIn = (flags: number): number | null => (flags & 32 ? flags >>> 16 : null)
  for (let at = 0; at < quads.byteLength; at += 80) {
    const flags = quads.getUint32(at + 36, true)
    items.push({
      band: (flags >> 8) & 255,
      clip: clipOf(frame, quads, at, slotIn(flags)),
      paint: () => paintQuad(painter, frame, at)
    })
  }
  for (let at = 0; at < images.byteLength; at += 64) {
    const flags = images.getUint32(at + 60, true)
    items.push({
      band: (flags >> 8) & 255,
      clip: clipOf(frame, images, at, slotIn(flags)),
      paint: () => paintImage(painter, frame, at, scale)
    })
  }
  for (let at = 0; at < runs.byteLength; at += 64) {
    const align = runs.getUint8(at + 43)
    items.push({
      band: (align & 72) === 72 ? runs.getUint8(at + 20) : 0,
      clip: clipOf(frame, runs, at, align & 64 ? runs.getUint32(at + 16, true) : null),
      paint: () => paintRun(painter, frame, at)
    })
  }
  context.setTransform(scale, 0, 0, scale, 0, 0)
  context.clearRect(0, 0, width, height)
  let clip: Clip | null = null
  for (const item of items.toSorted((a, b) => a.band - b.band)) {
    const { clip: next } = item
    if (clip?.length !== next.length || next.some((side, at) => side !== clip?.[at])) {
      if (clip) {
        context.restore()
      }
      context.save()
      clipTo(context, next)
      clip = next
    }
    item.paint()
  }
  if (clip) {
    context.restore()
  }
}

export type BloodControl = {
  id: string
  name: string
  /** The row it stands for, by its place in the feed; its name is then only this number. */
  row: { kind: 'thread' | 'project' | 'bot' | 'line' | 'session'; at: number } | null
  rect: Rect
  selected: boolean
  press: [low: number, high: number]
}

const BUTTON_ROLE = 7

const ROW_SIGNS = {
  '#': 'thread',
  '=': 'project',
  '@': 'bot',
  '+': 'line',
  '~': 'session'
} as const

function rowOf(name: string): BloodControl['row'] {
  const sign = name.charAt(0)
  return sign === '#' || sign === '=' || sign === '@' || sign === '+' || sign === '~'
    ? { kind: ROW_SIGNS[sign], at: Number(name.slice(1)) }
    : null
}

/** The buttons in a frame, for the keyboard and screen readers. */
export function readBloodControls({ controls, names }: BloodFrame): BloodControl[] {
  const out: BloodControl[] = []
  for (let at = 0; at < controls.byteLength; at += 64) {
    if (controls.getUint8(at + 56) !== BUTTON_ROLE) {
      continue
    }
    const say = (offset: number): string =>
      decoder.decode(
        new Uint8Array(
          names.buffer,
          names.byteOffset + controls.getUint32(at + offset, true),
          controls.getUint32(at + offset + 4, true)
        )
      )
    const name = say(32) || say(40)
    out.push({
      id: controls.getBigUint64(at, true).toString(16),
      name,
      row: rowOf(name),
      rect: rectAt(controls, at + 16),
      selected: (controls.getUint8(at + 57) & 4) !== 0,
      press: [controls.getInt32(at, true), controls.getInt32(at + 4, true)]
    })
  }
  return out
}
