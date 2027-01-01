// The bots behind an open main row, one line each under it, as Blood draws them (BehindFacts.tsx).
import { ChevronDown, ChevronRight, Users } from 'lucide-react'
import { CardWorkingSpinner } from '@/components/sidebar/workspace-card/slots/WorktreeCardSlot'
import StatusIndicator from '@/components/sidebar/workspace-card/surface/StatusIndicator'
import { StarterGuide } from '@/components/sidebar/worktree-list/rows/lineage-guides'
import { GaugeMaxIcon } from '@/components/icons/GaugeMaxIcon'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  EXECUTION_HOST_LABEL_FIELDS,
  selectExecutionHostDisplayLabel
} from '@/runtime/hosts/display/execution-host-display-label'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { mainBotEntryHost } from '#shared/bots/sidebar/bot-sidebar-main-bots'
import { BotAvatar } from '../../avatars/BotAvatar'
import { BotNeedsYouBadge } from '../../needs-you/BotNeedsYouBadge'
import { BOT_ROW_END_CLASS_NAME } from '../rows/BotRowText'
import { openBotFromSidebar, openBotGroupFromSidebar } from '../rows/open-bot-row'
import {
  useBehindBotLine,
  useBehindGroupLine,
  type BehindEntry,
  type BehindLine,
  type BehindLineOf
} from './use-behind-line'
import { useBehindOrder } from './use-behind-order'
import { useRowsBehind, type RowsBehind } from './use-main-bots'

const nothing = (): void => {}

export function openBehind(entry: BehindEntry): void {
  if (entry.kind === 'bot') {
    openBotFromSidebar(entry.bot, nothing)
  } else {
    openBotGroupFromSidebar(entry.group, nothing)
  }
}

/** What opens them under a main row that is a bot, whose own arrow is for its chats. */
export function useMoreLabel({ entries }: RowsBehind): string {
  const t = useTranslate()
  const host = useAppStoreFields(EXECUTION_HOST_LABEL_FIELDS, (state) =>
    entries[0] ? selectExecutionHostDisplayLabel(state, mainBotEntryHost(entries[0]), { t }) : ''
  )
  return t('bots.main.moreOn', '{{count}} more on {{host}}', { count: entries.length, host })
}

export function BotsUnderMain({
  mainId,
  dragged = false,
  isBot = false
}: {
  mainId: string
  /** Stands in for what Blood draws while a row is dragged. */
  dragged?: boolean
  isBot?: boolean
}): React.JSX.Element | null {
  const behind = useRowsBehind(mainId)
  const more = useMoreLabel(behind)
  const { fold } = behind
  const Arrow = fold?.open ? ChevronDown : ChevronRight
  return fold && (isBot || fold.open) ? (
    <div className={cn('mr-1.5 ml-2.5 flex flex-col gap-1 pb-1.5', !isBot && 'pt-1')}>
      {isBot ? (
        <button
          type="button"
          aria-expanded={fold.open}
          className={cn(
            'worktree-sidebar-card-hover flex h-6 cursor-pointer items-center rounded-md pl-5.5 text-left text-xs text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
            BOT_ROW_END_CLASS_NAME.line
          )}
          onClick={fold.onToggle}
        >
          <span className="truncate">{more}</span>
          <Arrow
            aria-hidden
            strokeWidth={1.5}
            className="ml-auto size-4 shrink-0 translate-x-[3.5px]"
          />
        </button>
      ) : null}
      {fold.open ? <Lines mainId={mainId} behind={behind} dragged={dragged} /> : null}
    </div>
  ) : null
}

function Lines({
  mainId,
  behind,
  dragged
}: {
  mainId: string
  behind: RowsBehind
  dragged: boolean
}): React.JSX.Element {
  const entries = useBehindOrder(mainId, behind, dragged, dragged)
  return (
    <div className="ml-3.5 flex flex-col gap-1">
      {entries.map((entry, at) => {
        const line = {
          count: behind.counts.get(entry.id) ?? 0,
          state: behind.states.get(entry.id),
          isActive: behind.front.has(entry.id)
        }
        return (
          <div key={entry.id} className="relative">
            <StarterGuide branch goesOn={at < entries.length - 1} />
            {entry.kind === 'bot' ? (
              <BotLine {...line} entry={entry} />
            ) : (
              <GroupLine {...line} entry={entry} />
            )}
          </div>
        )
      })}
    </div>
  )
}

function BotLine(props: BehindLineOf<Extract<BehindEntry, { kind: 'bot' }>>): React.JSX.Element {
  return (
    <LineButton
      line={useBehindBotLine(props)}
      picture={<BotAvatar bot={props.entry.bot} className="size-4 rounded-sm text-3xs" />}
      count={props.count}
      onOpen={() => openBehind(props.entry)}
    />
  )
}

function GroupLine(
  props: BehindLineOf<Extract<BehindEntry, { kind: 'group' }>>
): React.JSX.Element {
  return (
    <LineButton
      line={useBehindGroupLine(props)}
      picture={<Users aria-hidden className="size-4 p-0.5 text-muted-foreground" />}
      count={props.count}
      onOpen={() => openBehind(props.entry)}
    />
  )
}

function LineButton({
  line: { name, value, sign, words, unread, active, dimmed },
  picture,
  count,
  onOpen
}: {
  line: BehindLine
  picture: React.ReactNode
  count: number
  onOpen: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-worktree-card-surface="true"
      data-worktree-card-active={active ? 'primary' : undefined}
      className={cn(
        'ml-1 flex h-6 w-[calc(100%-0.25rem)] cursor-pointer items-center gap-1.5 rounded-md pl-2 text-left text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        !active && 'worktree-sidebar-card-hover',
        BOT_ROW_END_CLASS_NAME.line,
        dimmed && !active && 'text-muted-foreground'
      )}
      onClick={onOpen}
    >
      {picture}
      <span className={cn('min-w-0 flex-1 truncate', (unread || active) && 'font-semibold')}>
        {name}
      </span>
      {words ? <span className="sr-only">{words}</span> : null}
      {count ? (
        <BotNeedsYouBadge count={count} />
      ) : sign === 'limited' ? (
        <GaugeMaxIcon aria-hidden className="size-3 text-status-warning-text" strokeWidth={2.5} />
      ) : sign === 'working' ? (
        <CardWorkingSpinner />
      ) : sign ? (
        <StatusIndicator status={sign} showTooltip={false} aria-hidden />
      ) : (
        <span className="text-3xs text-muted-foreground">{value}</span>
      )}
    </button>
  )
}
