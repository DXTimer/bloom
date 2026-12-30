import type { BotGroupFace } from '#shared/bots/groups/bot-group-face-layout'
import type { AvatarArt } from './bot-art'
import { iconDrawing } from './bot-icons'

/** Pixels for each point. */
export const SCALE = 3

export type Box = Pick<BotGroupFace<never>, 'x' | 'y' | 'size'>
export type Context = CanvasRenderingContext2D

/** Colors, sizes and fonts as the page has them where `probe` is. */
function pageStyle(probe: HTMLElement) {
  const kept = new Map<string, string>()
  const read = (css: string, set: (style: CSSStyleDeclaration) => string): string => {
    let value = kept.get(css)
    if (value === undefined) {
      value = set(probe.style) || css
      kept.set(css, value)
    }
    return value
  }
  const computed = getComputedStyle(probe)
  return {
    ink: (css: string) =>
      read(css, (style) => {
        style.color = css
        return computed.color
      }),
    radius: (css: string) =>
      Number.parseFloat(
        read(css, (style) => {
          style.borderRadius = css
          return computed.borderTopLeftRadius
        })
      ) || 0,
    family: computed.fontFamily,
    spacing: computed.letterSpacing,
    dark: document.documentElement.classList.contains('dark')
  }
}

/** Shapes, letters, icons and images on a canvas, in the page's colors. */
export function createBotBrushes(probe: HTMLElement, onReady: () => void) {
  let page = pageStyle(probe)
  const family = (): string => page.family
  const images = new Map<string, HTMLImageElement>()
  let missing = false
  const measure = document.createElement('canvas').getContext('2d')

  /** Null until the browser has read it, or when it cannot. */
  const imageOf = (src: string): HTMLImageElement | null => {
    let image = images.get(src)
    if (!image) {
      image = new Image()
      image.addEventListener('load', onReady, { once: true })
      image.src = src
      images.set(src, image)
    }
    if (!image.complete) {
      missing = true
      return null
    }
    // Drawing one that failed to load throws.
    return image.naturalWidth > 0 ? image : null
  }
  const icon = (context: Context, name: string, ink: string, { x, y, size }: Box): void => {
    const drawing = iconDrawing(name, onReady)
    if (!drawing) {
      missing = true
      return
    }
    let src = 'src' in drawing ? drawing.src : ''
    if ('svg' in drawing) {
      const side = `width="${size * SCALE}" height="${size * SCALE}"`
      const own = drawing.svg.replace(/^<svg([^>]*)>/, (_, rest: string) => {
        const other = rest.replace(/ (?:width|height|style)="[^"]*"/g, '')
        return `<svg${other} ${side} style="color:${page.ink(ink)}">`
      })
      src = `data:image/svg+xml,${encodeURIComponent(own)}`
    }
    const image = imageOf(src)
    if (image) {
      context.drawImage(image, x, y, size, size)
    }
  }
  const disc = (context: Context, x: number, y: number, radius: number, ink: string): void => {
    context.beginPath()
    context.arc(x, y, radius, 0, 7)
    context.fillStyle = page.ink(ink)
    context.fill()
  }
  /** A clear round hole, for a mark or a face that lies over what is there. */
  const hole = (context: Context, x: number, y: number, radius: number): void => {
    context.save()
    context.globalCompositeOperation = 'destination-out'
    context.beginPath()
    context.arc(x, y, radius + 0.25, 0, 7)
    context.fill()
    context.restore()
  }
  const letters = (
    context: Context,
    text: string,
    ink: string,
    font: string,
    { x, y, size }: Box
  ): void => {
    context.fillStyle = page.ink(ink)
    context.font = `${font} ${family()}`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, x + size / 2, y + size / 2)
  }
  const clipTo = (context: Context, { x, y, size }: Box, radius: number): void => {
    context.beginPath()
    context.roundRect(x, y, size, size, radius)
    context.clip()
  }
  const covering = (context: Context, image: HTMLImageElement, { x, y, size }: Box): void => {
    const side = Math.min(image.naturalWidth, image.naturalHeight)
    const [left, top] = [(image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2]
    context.drawImage(image, left, top, side, side, x, y, size, size)
  }
  const sprite = (
    context: Context,
    { sheet, sheetSize, rect }: NonNullable<AvatarArt['face']>,
    [x, y, width, height]: readonly [number, number, number, number]
  ): boolean => {
    const image = imageOf(sheet)
    if (!image) {
      return false
    }
    const zoom = image.naturalWidth / sheetSize[0]
    const [left, top, wide, high] = rect
    context.drawImage(image, left * zoom, top * zoom, wide * zoom, high * zoom, x, y, width, height)
    return true
  }
  /** An emoji's or initial's tile, which has a border. */
  const letterTile = (
    context: Context,
    text: string,
    ink: string,
    font: string,
    box: Box,
    radius: number
  ): void => {
    clipTo(context, box, radius)
    context.fillStyle = page.ink('var(--muted)')
    context.fill()
    context.strokeStyle = page.ink('var(--border)')
    context.lineWidth = 2
    context.stroke()
    letters(context, text, ink, font, box)
  }
  return {
    ink: (css: string): string => page.ink(css),
    radius: (css: string): number => page.radius(css),
    isDark: (): boolean => page.dark,
    imageOf,
    icon,
    disc,
    hole,
    letters,
    clipTo,
    covering,
    sprite,
    letterTile,
    /** How wide a link's words are; some links are a button, which is a little heavier. */
    wide(text: string, size: number, weight = 500): number {
      if (!measure) {
        return 0
      }
      measure.font = `${weight} ${size}px ${page.family}`
      measure.letterSpacing = page.spacing
      return measure.measureText(text).width
    },
    /** The page's colors changed. */
    renew(): void {
      page = pageStyle(probe)
    },
    /** Whether something was not there yet since the last time this was asked. */
    takeMissing(): boolean {
      const was = missing
      missing = false
      return was
    },
    /** Lets go of images that have been drawn, once there are many. */
    sweep(most: number): void {
      if (images.size > most) {
        images.clear()
      }
    }
  }
}
export type BotBrushes = ReturnType<typeof createBotBrushes>
