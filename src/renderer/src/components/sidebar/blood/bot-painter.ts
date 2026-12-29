import { glyphTileStyle, isBareRepoMark } from '@/components/repo/RepoMark'
import type { BotGroupFace } from '#shared/bots/groups/bot-group-face-layout'
import { BOT_GROUP_FACE_GAP } from '#shared/bots/groups/bot-group-face-layout'
import type { RepoIcon } from '#shared/repository/appearance/repo-icon'
import { monogramFontScale } from '#shared/repository/appearance/repo-monogram'
import { softMarkColors } from '#shared/repository/appearance/repo-badge-color'
import type { AvatarArt, BadgeArt, LineMark, RowArt } from './bot-art'
import { iconDrawing } from './bot-icons'

/** A bot's picture box: the 32px face plus the 4px its corner mark sticks out. */
const PICTURE = 36
const SIDE = 32
const FACE = 24
const SCALE = 3
const MOST_KEPT = 500

export type FaceRing = 'attention' | 'working' | 'current' | null
type Box = Pick<BotGroupFace<never>, 'x' | 'y' | 'size'>
type Context = CanvasRenderingContext2D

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

/** Draws bots' pictures and the marks of their lines from data, each once while what it shows stays the same. */
export function createBotPainter(probe: HTMLElement, onReady: () => void) {
  let page = pageStyle(probe)
  const kept = new Map<string, HTMLCanvasElement>()
  const images = new Map<string, HTMLImageElement>()
  let missing = false
  /** Since the last sweep. */
  const used = new Set<string>()
  let waits = false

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
    context.font = `${font} ${page.family}`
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
  const avatar = (
    context: Context,
    art: AvatarArt,
    box: Box,
    radius: number,
    font: number
  ): void => {
    const { x, y, size } = box
    context.save()
    if (!art.src) {
      letterTile(context, art.letter, 'var(--foreground)', `600 ${font}px`, box, radius)
    } else {
      clipTo(context, box, radius)
      if (art.tile) {
        context.fillStyle = page.ink(art.tile)
        context.fill()
      }
      const rim = art.rim && imageOf(art.rim)
      if (rim) {
        covering(context, rim, box)
      }
      if (!art.face || !sprite(context, art.face, [x, y, size, size])) {
        const image = imageOf(art.src)
        if (image) {
          covering(context, image, box)
        }
      }
      if (art.outfit) {
        const [left, top, width, height] = art.outfit.at.map((at) => (at / 128) * size)
        sprite(context, art.outfit.sprite, [x + left, y + top, width, height])
      }
    }
    if (art.veil) {
      context.fillStyle = 'rgb(0 0 0 / 40%)'
      context.fillRect(x, y, size, size)
      const side = Math.min(16, size / 2)
      const middle = { x: x + (size - side) / 2, y: y + (size - side) / 2, size: side }
      icon(context, 'loader', '#fff', middle)
    }
    context.restore()
  }
  /** RepoIconGlyph: a chosen icon of a project or a folder. */
  const repoIcon = (
    context: Context,
    glyph: RepoIcon,
    color: string | undefined,
    box: Box,
    { icon: side, emoji }: { icon: number; emoji: number }
  ): void => {
    const { x, y, size } = box
    if (glyph.type === 'letters') {
      const soft = softMarkColors(color, page.dark ? 'dark' : 'light')
      clipTo(context, box, size * 0.22)
      context.fillStyle = soft.background
      context.fill()
      const font = `600 ${monogramFontScale(glyph.text) * size}px`
      letters(context, glyph.text, soft.foreground, font, box)
    } else if (glyph.type === 'emoji') {
      letters(context, glyph.emoji, 'var(--foreground)', `400 ${emoji}px`, box)
    } else if (glyph.type === 'image') {
      const image = imageOf(glyph.src)
      if (image) {
        covering(context, image, box)
      }
    } else {
      const at = { x: x + (size - side) / 2, y: y + (size - side) / 2, size: side }
      icon(context, `repo:${glyph.name}`, color ?? 'var(--foreground)', at)
    }
  }
  const folder = (
    context: Context,
    { icon: glyph, color }: Extract<RowArt, { kind: 'folder' }>
  ): void => {
    const box = { x: 0, y: 0, size: SIDE }
    context.save()
    const isImage = typeof glyph !== 'string' && glyph.type === 'image'
    clipTo(context, box, isImage ? SIDE * 0.22 : page.radius('var(--radius-md)'))
    if (!isImage) {
      const [tint, share] =
        typeof glyph === 'string' && color ? [color, 15] : ['var(--foreground)', 6]
      context.fillStyle = page.ink(`color-mix(in srgb, ${tint} ${share}%, transparent)`)
      context.fill()
    }
    if (typeof glyph === 'string') {
      const ink = color || 'var(--muted-foreground)'
      icon(context, `folder:${glyph}`, ink, { x: 8, y: 8, size: 16 })
    } else {
      repoIcon(context, glyph, color || undefined, box, { icon: 24, emoji: 16.2 })
    }
    context.restore()
  }
  /** bot-avatar-status-badge.tsx: the corner mark, in a hole cut from the picture. */
  const badge = (context: Context, { status, sleeping, stopped }: BadgeArt): void => {
    const [x, y] = [SIDE - 3, SIDE - 3]
    if (stopped) {
      hole(context, x, y, 10)
      disc(context, x, y, 8, 'var(--status-warning)')
      icon(context, 'gauge', '#000', { x: x - 5.5, y: y - 5.5, size: 11 })
      return
    }
    if (status === null || (!sleeping && (status === 'active' || status === 'done'))) {
      return
    }
    const [name, ink] = sleeping
      ? ['moon', 'var(--muted-foreground)']
      : status === 'monitoring'
        ? ['activity', 'var(--agent-working-text)']
        : status === 'permission'
          ? ['question', 'var(--agent-question)']
          : status === 'unconfirmed'
            ? ['dashed', 'var(--color-amber-500)']
            : ['', '']
    // The turning ring is Blood's.
    hole(context, x, y, name || status === 'working' ? 8 : 6)
    if (name) {
      icon(context, name, ink, { x: x - 6, y: y - 6, size: 12 })
    } else if (status === 'failed') {
      disc(context, x, y, 3, 'var(--color-red-500)')
    } else if (status === 'interrupted') {
      disc(context, x, y, 3, 'var(--muted-foreground)')
    } else if (status === 'inactive') {
      disc(context, x, y, 4, 'color-mix(in srgb, var(--color-neutral-500) 40%, transparent)')
    }
  }
  const mark = (context: Context, one: LineMark, middle: number): void => {
    if (one.kind === 'dot') {
      disc(context, one.x + one.size / 2, middle, one.size / 2, one.ink)
      return
    }
    if (one.kind === 'chat') {
      const box = { x: one.x, y: middle - 6, size: 12 }
      icon(context, one.icon, 'var(--muted-foreground)', box)
      if (one.live) {
        const [x, y] = [box.x + 11.5, box.y + 11.5]
        hole(context, x, y, 4.5)
        if (one.live === 'needs-you') {
          disc(context, x, y, 3.5, 'var(--agent-question)')
        }
      }
      return
    }
    context.save()
    if (one.kind === 'project') {
      const { icon: glyph, color } = one.look
      const box = { x: one.x, y: middle - 8, size: 16 }
      const bare = isBareRepoMark(one.look)
      const tiled = !bare && (glyph.type === 'lucide' || glyph.type === 'emoji')
      clipTo(context, box, 4)
      if (tiled) {
        const { backgroundColor, boxShadow } = glyphTileStyle(color)
        context.fillStyle = page.ink(backgroundColor)
        context.fill()
        context.strokeStyle = page.ink(boxShadow.slice(boxShadow.indexOf('color-mix')))
        context.lineWidth = 1
        context.stroke()
      }
      repoIcon(context, glyph, bare ? undefined : color, box, { icon: 14, emoji: 10.8 })
    } else {
      const { x, size } = one
      if (one.box) {
        const failed = one.box === 'failed'
        context.beginPath()
        context.roundRect(x + (size - 15) / 2, middle - 7.5, 15, 15, 4)
        context.fillStyle = page.ink(
          failed
            ? 'color-mix(in srgb, var(--destructive) 10%, transparent)'
            : 'var(--worktree-sidebar)'
        )
        context.fill()
        context.lineWidth = 1
        context.strokeStyle = page.ink(
          failed
            ? 'color-mix(in srgb, var(--destructive) 40%, transparent)'
            : 'var(--worktree-sidebar-border)'
        )
        context.stroke()
      }
      context.globalAlpha = one.alpha ?? 1
      if (one.grey) {
        context.filter = 'contrast(1.25) grayscale(1)'
      }
      icon(context, one.icon, one.ink, { x, y: middle - size / 2, size })
    }
    context.restore()
  }

  /** Draws only what is not there yet; a drawing that still misses a part is not kept. */
  const drawn = (
    key: string,
    width: number,
    height: number,
    draw: (context: Context) => void
  ): HTMLCanvasElement => {
    used.add(key)
    const there = kept.get(key)
    if (there) {
      return there
    }
    const canvas = document.createElement('canvas')
    canvas.width = width * SCALE
    canvas.height = height * SCALE
    const context = canvas.getContext('2d')
    missing = false
    if (context) {
      context.scale(SCALE, SCALE)
      draw(context)
    }
    if (missing) {
      waits = true
    } else {
      kept.set(key, canvas)
    }
    return canvas
  }

  const measure = document.createElement('canvas').getContext('2d')
  return {
    /** The page's colors changed. */
    renew(): void {
      page = pageStyle(probe)
      kept.clear()
    },
    /** After each round: lets go of what it did not use, once there is much. */
    sweep(): void {
      if (kept.size > MOST_KEPT) {
        kept.forEach((_, key) => {
          if (!used.has(key)) {
            kept.delete(key)
          }
        })
      }
      if (images.size > MOST_KEPT && !waits) {
        images.clear()
      }
      used.clear()
      waits = false
    },
    /** The row's picture with its corner mark. */
    row(
      art: RowArt,
      state: BadgeArt,
      faceOf: (id: string) => RowArt | undefined
    ): HTMLCanvasElement {
      const members = art.kind === 'group' ? art.circles.map(({ who }) => faceOf(who)) : []
      return drawn(JSON.stringify([art, state, members]), PICTURE, PICTURE, (context) => {
        context.save()
        // A stopped bot's picture fades so the amber badge carries the row.
        context.globalAlpha = state.stopped ? 0.4 : 1
        if (art.kind === 'bot') {
          avatar(context, art, { x: 0, y: 0, size: SIDE }, page.radius('var(--radius-md)'), 14)
        } else if (art.kind === 'folder') {
          folder(context, art)
        } else {
          // Back to front: each cuts a gap from those under it.
          art.circles.forEach((circle, at) => {
            const half = circle.size / 2
            if (at > 0) {
              hole(context, circle.x + half, circle.y + half, half + BOT_GROUP_FACE_GAP)
            }
            const member = members[at]
            if (member?.kind === 'bot') {
              avatar(context, member, circle, half, circle.font)
            } else if (circle.more) {
              context.save()
              const ink = 'var(--muted-foreground)'
              letterTile(context, circle.more, ink, `500 ${circle.font}px`, circle, half)
              context.restore()
            }
          })
        }
        context.restore()
        badge(context, state)
      })
    },
    /** The round face in the folded header with its ring, BotCollapsedPreview.tsx. */
    face(art: AvatarArt, ring: FaceRing): HTMLCanvasElement {
      return drawn(JSON.stringify([art, ring]), FACE, FACE, (context) => {
        const middle = FACE / 2
        if (ring === 'attention') {
          disc(context, middle, middle, 11.5, 'var(--status-warning-text)')
        } else if (ring !== 'working') {
          const ink = ring === 'current' ? 'var(--sidebar-foreground)' : 'var(--sidebar)'
          disc(context, middle, middle, 12, ink)
        }
        const gap = ring === 'attention' || ring === 'working'
        disc(context, middle, middle, 10, 'var(--worktree-sidebar)')
        context.beginPath()
        context.arc(middle, middle, gap ? 9 : 10, 0, 7)
        context.clip()
        avatar(context, art, { x: 2, y: 2, size: 20 }, 10, 8.75)
      })
    },
    /** A line's marks side by side; `middle` is that of its first row of text. */
    marks(marks: readonly LineMark[], width: number, height: number, middle: number) {
      return width > 0 && marks.length > 0
        ? drawn(JSON.stringify([marks, width, height]), Math.ceil(width), height, (context) =>
            marks.forEach((one) => mark(context, one, middle))
          )
        : null
    },
    /** How wide a link's words are; some links are a button, which is a little heavier. */
    wide(text: string, size: number): number {
      if (!measure) {
        return 0
      }
      measure.font = `500 ${size}px ${page.family}`
      measure.letterSpacing = page.spacing
      return measure.measureText(text).width
    }
  }
}
export type BotPainter = ReturnType<typeof createBotPainter>
