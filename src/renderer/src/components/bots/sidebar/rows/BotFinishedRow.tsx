import { ChevronDown, ChevronRight } from 'lucide-react'
import { StarterGuide } from '@/components/sidebar/worktree-list/rows/lineage-guides'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '#shared/bot-types'
import type { BotSidebarFinishedLines } from '#shared/bots/sidebar/bot-sidebar-tree'
import type { Worktree } from '#shared/worktree/types'
import { toggleBotFinishedLines, useAnyLineUnread } from '../../work/use-bot-finished-lines'
import { BOT_ROW_END_CLASS_NAME } from './BotRowText'

export function botFinishedLabel(t: Translate, count: number): string {
  return t('bots.chats.finishedWorkers', '{{count}} finished', {
    count,
    defaultValue_one: '{{count}} finished'
  })
}

export function botFinishedNews(t: Translate): string {
  return t('bots.chats.finishedNews', 'not all looked at yet')
}

/** The row a chat's finished workers stand behind; a press anywhere on it shows or hides them. */
export function BotFinishedRow({
  bot,
  chatId,
  finished,
  textLeft,
  goesOn
}: {
  bot: Bot
  chatId: string
  finished: BotSidebarFinishedLines<Worktree>
  /** Where the workers' titles start. */
  textLeft: number
  /** The chat started one of the workers listed under it. */
  goesOn: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const news = useAnyLineUnread(finished.all)
  const Arrow = finished.open ? ChevronDown : ChevronRight
  return (
    <div className="relative">
      <StarterGuide branch goesOn={goesOn} reach={textLeft - 4} />
      <button
        type="button"
        data-bot-finished-row={chatId}
        aria-expanded={finished.open}
        className={cn(
          'worktree-sidebar-card-hover ml-1 flex h-6 w-[calc(100%-0.25rem)] cursor-pointer items-center gap-1.25 rounded-md border border-transparent text-left text-xs text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
          BOT_ROW_END_CLASS_NAME.worker
        )}
        // Past its margin and border.
        style={{ paddingLeft: textLeft - 5 }}
        onClick={() => toggleBotFinishedLines(bot, chatId, finished.open)}
      >
        <span className="truncate">{botFinishedLabel(t, finished.all.length)}</span>
        {news ? (
          <>
            <span aria-hidden className="size-1.75 shrink-0 rounded-full bg-activity-bell-dot" />
            <span className="sr-only">{botFinishedNews(t)}</span>
          </>
        ) : null}
        {/* Drawn as large and as thin as the check marks, and on their middle. */}
        <Arrow
          aria-hidden
          strokeWidth={1.5}
          className="ml-auto size-4 shrink-0 translate-x-[3.5px]"
        />
      </button>
    </div>
  )
}
