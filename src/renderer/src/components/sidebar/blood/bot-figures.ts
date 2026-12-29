import { glyphTileStyle, isBareRepoMark } from '@/components/repo/RepoMark'
import { softMarkColors } from '#shared/repository/appearance/repo-badge-color'
import type { RepoIcon } from '#shared/repository/appearance/repo-icon'
import { monogramFontScale } from '#shared/repository/appearance/repo-monogram'
import type { AvatarArt, BadgeArt, LineMark, RowArt } from './bot-art'
import type { BotBrushes, Box, Context } from './bot-brushes'

/** A row's picture, `size-8`. */
export const SIDE = 32

/** What Orca's components draw for a bot's picture, a folder, a corner mark and the marks of a line. */
export function createBotFigures(brushes: BotBrushes) {
  const { ink, radius, isDark, imageOf, icon, disc, hole, letters, clipTo } = brushes
  const { covering, sprite, letterTile } = brushes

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
        context.fillStyle = ink(art.tile)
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
      const soft = softMarkColors(color, isDark() ? 'dark' : 'light')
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
    clipTo(context, box, isImage ? SIDE * 0.22 : radius('var(--radius-md)'))
    if (!isImage) {
      const [tint, share] =
        typeof glyph === 'string' && color ? [color, 15] : ['var(--foreground)', 6]
      context.fillStyle = ink(`color-mix(in srgb, ${tint} ${share}%, transparent)`)
      context.fill()
    }
    if (typeof glyph === 'string') {
      icon(context, `folder:${glyph}`, color || 'var(--muted-foreground)', { x: 8, y: 8, size: 16 })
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
    const [name, color] = sleeping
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
      icon(context, name, color, { x: x - 6, y: y - 6, size: 12 })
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
        context.fillStyle = ink(backgroundColor)
        context.fill()
        context.strokeStyle = ink(boxShadow.slice(boxShadow.indexOf('color-mix')))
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
        context.fillStyle = ink(
          failed
            ? 'color-mix(in srgb, var(--destructive) 10%, transparent)'
            : 'var(--worktree-sidebar)'
        )
        context.fill()
        context.lineWidth = 1
        context.strokeStyle = ink(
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
  return { avatar, folder, badge, mark }
}
