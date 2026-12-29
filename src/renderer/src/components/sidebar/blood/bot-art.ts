import { useBotPictureGenerating } from '@/components/bots/avatars/avatar-generation-requests'
import { useBotAvatarLook } from '@/components/bots/avatars/bot-avatar-image'
import { useBotMascotTileLook, type BotOutfitArt } from '@/components/bots/avatars/bot-mascot-look'
import { botMascotBitmap } from '@/components/bots/avatars/BotMascotBitmapTile'
import type { BotFolder } from '@/components/bots/folders/bot-sidebar-folders'
import type { BotOnHost } from '@/lib/bot-hosts'
import { parseBotAvatar } from '#shared/bot-avatar'
import type { Bot } from '#shared/bot-types'
import {
  DEFAULT_BOT_AVATAR_COLOR,
  isDarkBotAvatarColor
} from '#shared/bots/avatars/bot-avatar-color'
import { botFallback } from '#shared/bots/avatars/bot-avatar-fallback'
import { wornBotOutfit } from '#shared/bots/avatars/bot-avatar-outfit'
import type { RepoMarkAppearance } from '#shared/repository/appearance/repo-mark-appearance'
import type { WorktreeStatus } from '#shared/worktree/row-display/worktree-status-rollup'

/** A bot's picture: a mascot in its layers on a color, an upload, or a letter. */
export type AvatarArt = {
  /** Behind a mascot; empty for any other picture. */
  tile: string
  /** A mascot's light edge on a dark color, under it. */
  rim: string
  src: string
  /** Drawn in place of `src` once it is there: a mascot whose outfit redraws its face. */
  face: BotOutfitArt['sprite'] | null
  outfit: BotOutfitArt | null
  letter: string
  /** A new picture is being made. */
  veil: boolean
}
/** One of a group's circles: a member's picture, by its name in the book, or how many more there are. */
type CircleArt = { x: number; y: number; size: number; font: number; who: string; more: string }

export type RowArt =
  | ({ kind: 'bot' } & AvatarArt)
  | { kind: 'group'; circles: CircleArt[] }
  | { kind: 'folder'; icon: BotFolder['icon']; color: string }

export type BadgeArt = { status: WorktreeStatus | null; sleeping: boolean; stopped: boolean }

/** What stands before a line's title or at its end; `ink` is a color as CSS says it. */
export type LineMark =
  | {
      kind: 'icon'
      icon: string
      x: number
      size: number
      ink: string
      alpha?: number
      /** Without its own colors. */
      grey?: boolean
      /** The small box around an SSH host that can be connected. */
      box?: 'quiet' | 'failed'
    }
  | { kind: 'dot'; x: number; size: number; ink: string }
  | { kind: 'chat'; icon: string; x: number; live: string }
  | { kind: 'project'; x: number; look: RepoMarkAppearance }

type AvatarBot = Pick<Bot, 'id' | 'name' | 'avatar' | 'avatarColor' | 'avatarOutfit'> & BotOnHost

/** What BotAvatar.tsx draws for a bot, as data. */
export function useBotArt(bot: AvatarBot): RowArt {
  const parsed = parseBotAvatar(bot.avatar)
  const id = parsed?.kind === 'mascot' ? parsed.id : null
  const { look } = useBotMascotTileLook(id, id && wornBotOutfit(bot.avatarOutfit), 'small')
  // A mascot has no upload to read.
  const { src } = useBotAvatarLook(id ? { ...bot, avatar: null } : bot)
  const veil = useBotPictureGenerating(bot)
  const letter = botFallback(bot)
  if (!id) {
    return {
      kind: 'bot',
      tile: '',
      rim: '',
      src: src ?? '',
      face: null,
      outfit: null,
      letter,
      veil
    }
  }
  const tile = bot.avatarColor ?? DEFAULT_BOT_AVATAR_COLOR
  return {
    kind: 'bot',
    tile,
    rim: (isDarkBotAvatarColor(tile) && botMascotBitmap(`${id}-rim`)) || '',
    src: botMascotBitmap(id) ?? '',
    face: look.face,
    outfit: look.outfit,
    letter,
    veil
  }
}
