// The hover card of a row in the Items list, which says what the card of a worker in the Bots list says:
// its state, the open question to answer there, its workers, else the last that was said on it.
import { useId, useMemo } from 'react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { KEEPS_HEIGHT_ATTRIBUTE } from '@/components/ui/use-keeps-open-card-height'
import { useNativeChatMessageTimeLabel } from '@/components/native-chat/messages/rows/NativeChatMessageTimestamp'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import type { Bot } from '#shared/bot-types'
import { botItemActorName } from '#shared/bots/items/bot-item-actor-name'
import type { BotItem } from '#shared/bots/items/bot-items'
import { parseExecutionHostId } from '#shared/execution-host/execution-host'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { isServerOff } from '../../answer-card/worker-server'
import { plainMessage } from '../../answer-card/worker-last-message'
import { BotItemHoverQuestion } from '../questions/BotItemHoverQuestion'
import { botItemStatusName } from '../status/bot-item-status-name'
import { BotItemStatusIcon } from '../status/BotItemStatusIcon'
import type { BotItemWaitingCard } from './bot-item-waiting-card'
import { BotItemCardWorkers, useItemWorkerStatuses } from './BotItemCardWorkers'
import { itemWorkers, itemWorkerState, type ItemWorker } from './item-card-workers'
import { useBotItemLastComment } from './use-bot-item-last-comment'

const WORDS = 'text-[13px] leading-5 text-foreground [overflow-wrap:anywhere]'

function StateLine({
  bot,
  item,
  quiet,
  heading,
  workers,
  statuses
}: {
  bot: Bot
  item: BotItem
  quiet: boolean
  heading: string | undefined
  workers: readonly ItemWorker[]
  statuses: readonly (AgentStatusEntry | undefined)[]
}): React.JSX.Element {
  const t = useTranslate()
  const host = parseExecutionHostId(bot.hostId)
  const ownServer = host?.kind === 'runtime' ? host.environmentId : null
  const servers = useRuntimeStatusByEnvironmentId()
  const busy = workers.filter((worker, at) => {
    const server = worker.hostEnvironmentId ?? ownServer
    return (
      itemWorkerState(worker, statuses[at]).kind === 'working' &&
      // Out of reach, nobody knows whether it still works.
      !(server && isServerOff(servers.get(server)))
    )
  }).length
  return (
    <div className="flex items-start gap-1.5 text-xs leading-4 text-muted-foreground">
      <span aria-hidden className="flex h-4 w-3 shrink-0 items-center justify-center">
        {busy > 0 && item.status === 'working' ? (
          <AgentWorkingSpinner size={10} />
        ) : (
          <BotItemStatusIcon status={item.status} stale={quiet} />
        )}
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {[
          heading ?? botItemStatusName(item.status, t),
          busy > 0
            ? t('bots.row.workersBusy', '{{count}} workers busy', {
                count: busy,
                defaultValue_one: '{{count}} worker busy'
              })
            : null
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </div>
  )
}

function LastComment({
  bot,
  item,
  now
}: {
  bot: Bot
  item: BotItem
  now: number
}): React.JSX.Element | null {
  const t = useTranslate()
  const locale = useIntlLocale()
  const { comment, waits } = useBotItemLastComment(bot, item)
  const fullTime = useNativeChatMessageTimeLabel(comment?.at)
  const said = typeof comment?.data.text === 'string' ? plainMessage(comment.data.text) : ''
  const words = said || (waits ? '' : (item.descriptionSnippet ?? ''))
  if (!words && !waits) {
    return null
  }
  return (
    <div
      data-item-card-comment={waits ? 'waiting' : ''}
      {...{ [KEEPS_HEIGHT_ATTRIBUTE]: '' }}
      // Its place is kept while it is read, so little moves when it comes.
      className={cn('border-t border-border pt-2', waits && 'invisible min-h-13')}
    >
      {comment && said ? (
        <p title={fullTime ?? undefined} className="text-xs leading-4 text-muted-foreground">
          {[botItemActorName(comment, item, t, bot), formatUiShortTimeAgo(comment.at, locale, now)]
            .filter(Boolean)
            .join(' · ')}
        </p>
      ) : null}
      <p className={cn(WORDS, 'line-clamp-5')}>{words}</p>
    </div>
  )
}

export function BotItemHoverCard({
  bot,
  item,
  question,
  waitingCard,
  wait,
  quiet,
  now,
  onOpen,
  onClose
}: {
  bot: Bot
  item: BotItem
  question: NonNullable<BotItem['question']> | null
  waitingCard: BotItemWaitingCard | null
  wait: BotItem['wait']
  /** Stale or snoozed: its sign is grey. */
  quiet: boolean
  now: number
  onOpen: () => void
  onClose: () => void
}): React.JSX.Element {
  const id = useId()
  const workers = useMemo(() => itemWorkers(item.links), [item.links])
  const statuses = useItemWorkerStatuses(workers)
  const note = waitingCard ? waitingCard.note : wait?.text
  return (
    <div
      data-worker-card=""
      role="group"
      aria-labelledby={id}
      tabIndex={-1}
      className="space-y-2 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-4 focus-visible:ring-offset-floating-surface"
    >
      <div
        id={id}
        className="text-[13px] leading-snug font-semibold text-foreground [overflow-wrap:anywhere]"
      >
        {item.title}
      </div>
      <StateLine
        bot={bot}
        item={item}
        quiet={quiet}
        heading={waitingCard?.heading}
        workers={workers}
        statuses={statuses}
      />
      {note ? <p className={cn(WORDS, 'line-clamp-5')}>{note}</p> : null}
      {question ? (
        <BotItemHoverQuestion
          bot={bot}
          item={item}
          question={question}
          onOpen={onOpen}
          onClose={onClose}
        />
      ) : null}
      {workers.length > 0 ? (
        <BotItemCardWorkers bot={bot} workers={workers} statuses={statuses} onClose={onClose} />
      ) : question ? null : (
        <LastComment bot={bot} item={item} now={now} />
      )}
    </div>
  )
}
