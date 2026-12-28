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

function clipTo(
  context: CanvasRenderingContext2D,
  clip: Rect,
  radii: number[] | null = null
): void {
  if (clip.every((side) => side === 0)) {
    return
  }
  context.beginPath()
  if (radii) {
    context.roundRect(...clip, radii)
  } else {
    context.rect(...clip)
  }
  context.clip()
}

function clipToSlot(context: CanvasRenderingContext2D, frame: BloodFrame, slot: number): void {
  const at = slot * 32
  if (at + 32 <= frame.clips.byteLength) {
    clipTo(context, rectAt(frame.clips, at), rectAt(frame.clips, at + 16))
  }
}

const clipOf = (
  context: CanvasRenderingContext2D,
  frame: BloodFrame,
  view: DataView,
  at: number,
  flags: number
): void =>
  flags & 32 ? clipToSlot(context, frame, flags >>> 16) : clipTo(context, rectAt(view, at + 16))

function paintQuad({ context }: BloodPainter, frame: BloodFrame, at: number, flags: number): void {
  const { quads } = frame
  const fill = colorAt(quads, at + 56)
  if (!fill || quads.getUint32(at + 32, true) !== 0) {
    return
  }
  clipOf(context, frame, quads, at, flags)
  context.fillStyle = fill
  context.beginPath()
  context.roundRect(
    ...rectAt(quads, at),
    [0, 2, 4, 6].map((offset) => half(quads, at + 40 + offset))
  )
  context.fill()
}

function paintImage(
  { context, icons, pictures }: BloodPainter,
  frame: BloodFrame,
  at: number,
  flags: number
): void {
  const { images } = frame
  const id = images.getUint32(at + 56, true)
  const icon = icons.get(id - 1) ?? pictures.get(id)
  const alpha = half(images, at + 54)
  if (!icon || alpha <= 0) {
    return
  }
  clipOf(context, frame, images, at, flags)
  context.globalAlpha = Math.min(1, alpha)
  context.drawImage(icon, ...rectAt(images, at))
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

type Run = { at: number; band: number }

function paintRun({ context, fontFamily }: BloodPainter, frame: BloodFrame, { at }: Run): void {
  const { runs, text } = frame
  const [x, y, w, h] = rectAt(runs, at)
  const align = runs.getUint8(at + 43)
  const size = runs.getUint16(at + 40, true) / POINTS
  if (align & 64) {
    clipToSlot(context, frame, runs.getUint32(at + 16, true))
  } else {
    clipTo(context, rectAt(runs, at + 16))
  }
  const [red, green, blue, alpha] = [44, 45, 46, 47].map((offset) => runs.getUint8(at + offset))
  context.fillStyle = `rgb(${red} ${green} ${blue} / ${alpha / 255})`
  context.font = `${FACE_WEIGHT[runs.getUint8(at + 42)] ?? 400} ${size}px ${fontFamily}`
  context.letterSpacing = LETTER_SPACING
  // Places letters between pixels, as the page's own text is; else each one jumps to a whole pixel.
  context.textRendering = 'geometricPrecision'
  context.textBaseline = 'alphabetic'
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText('')
  // As the page centres a line: on the font's whole-pixel ascent and descent.
  const drop = (Math.round(fontBoundingBoxAscent) - Math.round(fontBoundingBoxDescent)) / 2
  const words = decoder.decode(
    new Uint8Array(
      text.buffer,
      text.byteOffset + runs.getUint32(at + 32, true),
      runs.getUint32(at + 36, true)
    )
  )
  const side = align & 3
  context.textAlign = side === 1 ? 'center' : side === 2 ? 'right' : 'left'
  const count = Math.max(1, Math.round(h / LINE_HEIGHT))
  // A box Blood sized to the text itself is only its guess of the width.
  const lines = h > 24 || w > 60 ? wrap(context, words, w, count) : [words]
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
  type Item = { band: number; paint: () => void }
  const items: Item[] = []
  for (let at = 0; at < quads.byteLength; at += 80) {
    const flags = quads.getUint32(at + 36, true)
    items.push({ band: (flags >> 8) & 255, paint: () => paintQuad(painter, frame, at, flags) })
  }
  for (let at = 0; at < images.byteLength; at += 64) {
    const flags = images.getUint32(at + 60, true)
    items.push({ band: (flags >> 8) & 255, paint: () => paintImage(painter, frame, at, flags) })
  }
  for (let at = 0; at < runs.byteLength; at += 64) {
    const banded = (runs.getUint8(at + 43) & 72) === 72
    const run = { at, band: banded ? runs.getUint8(at + 20) : 0 }
    items.push({ band: run.band, paint: () => paintRun(painter, frame, run) })
  }
  context.setTransform(scale, 0, 0, scale, 0, 0)
  context.clearRect(0, 0, width, height)
  for (const { paint } of items.toSorted((a, b) => a.band - b.band)) {
    context.save()
    paint()
    context.restore()
  }
}

export type BloodControl = {
  id: string
  name: string
  /** The row it stands for, by its place in the feed; its name is then only this number. */
  row: { kind: 'thread' | 'project' | 'bot' | 'line'; at: number } | null
  rect: Rect
  selected: boolean
  press: [low: number, high: number]
}

const BUTTON_ROLE = 7

const ROW_SIGNS = { '#': 'thread', '=': 'project', '@': 'bot', '+': 'line' } as const

function rowOf(name: string): BloodControl['row'] {
  const sign = name.charAt(0)
  return sign === '#' || sign === '=' || sign === '@' || sign === '+'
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
