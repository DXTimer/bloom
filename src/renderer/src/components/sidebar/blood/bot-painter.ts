import { BOT_GROUP_FACE_GAP } from '#shared/bots/groups/bot-group-face-layout'
import type { AvatarArt, BadgeArt, LineMark, RowArt } from './bot-art'
import { createBotBrushes, SCALE, type Context } from './bot-brushes'
import { createBotFigures, SIDE } from './bot-figures'

/** A bot's picture box: the 32px face plus the 4px its corner mark sticks out. */
const PICTURE = 36
const FACE = 24
const MOST_KEPT = 500

export type FaceRing = 'attention' | 'working' | 'current' | null

/** Draws bots' pictures and the marks of their lines from data, each once while what it shows stays the same. */
export function createBotPainter(probe: HTMLElement, onReady: () => void) {
  const brushes = createBotBrushes(probe, onReady)
  const { radius, disc, hole, letterTile } = brushes
  const { avatar, folder, badge, mark } = createBotFigures(brushes)
  const kept = new Map<string, HTMLCanvasElement>()
  /** Since the last sweep. */
  const used = new Set<string>()
  let waits = false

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
    brushes.takeMissing()
    if (context) {
      context.scale(SCALE, SCALE)
      draw(context)
    }
    if (brushes.takeMissing()) {
      waits = true
    } else {
      kept.set(key, canvas)
    }
    return canvas
  }

  return {
    /** The page's colors changed. */
    renew(): void {
      brushes.renew()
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
      if (!waits) {
        brushes.sweep(MOST_KEPT)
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
          avatar(context, art, { x: 0, y: 0, size: SIDE }, radius('var(--radius-md)'), 14)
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
              const quiet = 'var(--muted-foreground)'
              letterTile(context, circle.more, quiet, `500 ${circle.font}px`, circle, half)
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
    wide: brushes.wide
  }
}
export type BotPainter = ReturnType<typeof createBotPainter>
