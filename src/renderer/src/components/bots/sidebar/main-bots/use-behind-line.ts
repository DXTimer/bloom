// What a bot or group says on its own line under the main row of its server, which is less than on a row.
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import { botGroupMemberBots } from '#shared/bots/groups/bot-group-roster'
import type { WorktreeStatus } from '#shared/worktree/row-display/worktree-status-rollup'
import { needsYouCount } from '../../needs-you/BotNeedsYouBadge'
import { useBotGroupRowFacts } from '../rows/BotGroupRow'
import { useBotPurposeSaid, useBotRowFacts } from '../rows/BotRow'
import type { BehindState, RowsBehind } from './use-main-bots'

export type BehindEntry = RowsBehind['entries'][number]
type Of<K extends BehindEntry['kind']> = Extract<BehindEntry, { kind: K }>
export type BehindLineOf<E> = {
  entry: E
  /** How many things wait for the person there. */
  count: number
  state: BehindState | undefined
  isActive: boolean
}
export type BehindLine = {
  name: string
  /** The time or a word, where no sign says more. */
  value: string
  needs: string
  sign: WorktreeStatus | 'limited' | null
  /** The sign in words, or that something is new. */
  words: string
  unread: boolean
  active: boolean
  dimmed: boolean
}

function lineOf(
  t: Translate,
  { entry, count, state, isActive }: BehindLineOf<BehindEntry>,
  { age, limit = null, dimmed = false }: { age: string; limit?: string | null; dimmed?: boolean }
): BehindLine {
  const sign = count ? null : state === 'worker-failed' ? 'failed' : (state ?? (limit && 'limited'))
  const unread = entry.home.isUnread
  return {
    name: entry.kind === 'bot' ? entry.bot.name : entry.group.name,
    value: count || sign ? '' : age,
    needs: count ? needsYouCount(count) : '',
    sign: sign || null,
    words: count
      ? ''
      : state === 'worker-failed'
        ? t('bots.main.workerFailed', 'A worker failed')
        : state
          ? getWorktreeStatusLabel(state)
          : (limit ?? (unread ? t('bots.chats.unread', 'Unread') : '')),
    unread,
    active: isActive,
    dimmed
  }
}

export function useBehindBotLine(line: BehindLineOf<Of<'bot'>>): BehindLine {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const { bot, home } = line.entry
  const { ageAt, stopTip, dimmed, details } = useBotRowFacts({ bot, home, isActive: line.isActive })
  useBotPurposeSaid(bot, false, details.description)
  const age = useNowSnapshot(60_000, (now) =>
    ageAt === null ? '' : formatUiShortTimeAgo(ageAt, intlLocale, now)
  )
  return lineOf(t, line, {
    age: bot.paused ? t('bots.row.paused', 'Paused') : age,
    limit: stopTip?.title,
    dimmed
  })
}

export function useBehindGroupLine(line: BehindLineOf<Of<'group'>>): BehindLine {
  const t = useTranslate()
  const { group, home } = line.entry
  const { age } = useBotGroupRowFacts({
    group,
    home,
    members: botGroupMemberBots(group, useBots()),
    isActive: line.isActive
  })
  return lineOf(t, line, { age: age ?? '' })
}
