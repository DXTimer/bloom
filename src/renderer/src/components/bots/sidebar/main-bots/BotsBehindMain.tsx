// What stands behind the main row of a server: in its hover card each one with what it does or asks,
// a click away, and the way to list them all again.
import { useState } from 'react'
import { ListTree } from 'lucide-react'
import StatusIndicator from '@/components/sidebar/workspace-card/surface/StatusIndicator'
import { Button } from '@/components/ui/button'
import { ContextMenuItem } from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { cn } from '@/lib/class-names'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import {
  EXECUTION_HOST_LABEL_FIELDS,
  selectExecutionHostDisplayLabel
} from '@/runtime/hosts/display/execution-host-display-label'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { botGroupFaces } from '#shared/bots/groups/bot-group-face-layout'
import { botGroupMemberBots } from '#shared/bots/groups/bot-group-roster'
import { ALL_BOTS } from '#shared/bots/sidebar/bot-sidebar-main-bots'
import type { ExecutionHostId } from '#shared/execution-host/execution-host'
import { BotAvatar } from '../../avatars/BotAvatar'
import { BotGroupFaces } from '../../groups/BotGroupFaces'
import { BotNeedsYouBadge } from '../../needs-you/BotNeedsYouBadge'
import { openBotFromSidebar, openBotGroupFromSidebar } from '../rows/open-bot-row'
import { chooseMainBot } from './main-bot-choice'
import type { BehindState, RowsBehind } from './use-main-bots'

const nothing = (): void => {}

type Props = { hostId: ExecutionHostId; behind: RowsBehind }

/** Lists every bot of the server again, from the menu of its main row. */
export function ShowAllBotsItem({ hostId, behind }: Props): React.JSX.Element | null {
  const t = useTranslate()
  return behind.entries.length > 0 ? (
    <ContextMenuItem onSelect={() => chooseMainBot(hostId, ALL_BOTS)}>
      <ListTree className="size-3.5" />
      {t('bots.main.showAllBots', 'Show all bots')}
    </ContextMenuItem>
  ) : null
}

/** Who waits, then who failed, works or has something new, then the rest. */
function rankOf(row: RowsBehind['entries'][number], behind: RowsBehind): number {
  const state = behind.states.get(row.id)
  return behind.counts.has(row.id) || state === 'permission'
    ? 0
    : state === 'working' || state === 'monitoring'
      ? 2
      : state
        ? 1
        : row.home.isUnread
          ? 3
          : 4
}

export function BotsBehindMain({ hostId, behind }: Props): React.JSX.Element | null {
  const t = useTranslate()
  const host = useAppStoreFields(EXECUTION_HOST_LABEL_FIELDS, (state) =>
    selectExecutionHostDisplayLabel(state, hostId, { t })
  )
  // As it was when the card opened, so nothing moves under the pointer.
  const [rows] = useState(() =>
    behind.entries.toSorted((a, b) => rankOf(a, behind) - rankOf(b, behind))
  )
  return rows.length > 0 ? (
    <div className="flex flex-col gap-1 border-t border-border pt-2">
      <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 flex-1 truncate">
          {t('bots.main.alsoOn', 'Also on {{host}}', { host })}
        </span>
        <Button
          type="button"
          variant="link"
          size="inlineText"
          onClick={() => chooseMainBot(hostId, ALL_BOTS)}
        >
          {t('bots.main.showAll', 'Show all')}
        </Button>
      </div>
      <div className="-mx-1.5 flex max-h-64 flex-col overflow-y-auto scrollbar-sleek">
        {rows.map((entry) => (
          <BehindRow
            key={entry.id}
            entry={entry}
            count={behind.counts.get(entry.id) ?? 0}
            state={behind.states.get(entry.id)}
          />
        ))}
      </div>
    </div>
  ) : null
}

function BehindRow({
  entry,
  count,
  state
}: {
  entry: RowsBehind['entries'][number]
  count: number
  state: BehindState | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const { isUnread } = entry.home
  const paused = entry.kind === 'bot' && entry.bot.paused
  const words = paused
    ? t('bots.row.paused', 'Paused')
    : state === 'worker-failed'
      ? t('bots.main.workerFailed', 'A worker failed')
      : state === 'failed' || state === 'unconfirmed'
        ? getWorktreeStatusLabel(state)
        : isUnread && !count && !state
          ? t('bots.chats.unread', 'Unread')
          : null
  return (
    <button
      type="button"
      className="flex h-7 min-w-0 shrink-0 cursor-pointer items-center gap-2 rounded-md px-1.5 text-left text-xs text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      onClick={() => {
        if (entry.kind === 'bot') {
          openBotFromSidebar(entry.bot, nothing)
        } else {
          openBotGroupFromSidebar(entry.group, nothing)
        }
      }}
    >
      {entry.kind === 'bot' ? (
        <BotAvatar bot={entry.bot} className="size-5 rounded text-2xs" />
      ) : (
        <GroupPicture group={entry.group} />
      )}
      <span className={cn('min-w-0 flex-1 truncate', isUnread && 'font-semibold')}>
        {entry.kind === 'bot' ? entry.bot.name : entry.group.name}
      </span>
      {words ? <span className="shrink-0 text-muted-foreground">{words}</span> : null}
      {count ? (
        <BotNeedsYouBadge count={count} />
      ) : state ? (
        <StatusIndicator status={state === 'worker-failed' ? 'failed' : state} />
      ) : null}
    </button>
  )
}

function GroupPicture({
  group
}: Pick<Extract<RowsBehind['entries'][number], { kind: 'group' }>, 'group'>): React.JSX.Element {
  const members = botGroupMemberBots(group, useBots())
  return <BotGroupFaces faces={botGroupFaces(members, botRefKey)} className="size-5" slot={20} />
}
