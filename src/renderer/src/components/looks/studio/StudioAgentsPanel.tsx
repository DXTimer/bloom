import type React from 'react'
import { Check } from 'lucide-react'
import { agentTypeToIconAgent } from '#shared/agent-status/presentation/agent-type-icon-agent'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import {
  activityThreadRowCopy,
  activityThreadStatusId,
  threadAgentStateLabel
} from '@/components/activity/threads/activity-thread-presentation'
import { BotAvatar } from '@/components/bots/avatars/BotAvatar'
import { useBotWindowScopedLists } from '@/components/bots/hosts/bot-window-scope'
import { usageLimitStopMeta } from '@/components/bots/core/BotUsageLimitMark'
import { BotRowLineText } from '@/components/bots/sidebar/rows/BotRowActivityLine'
import { useBotRowDetails } from '@/components/bots/sidebar/rows/BotHoverDetails'
import { openBotFromSidebar } from '@/components/bots/sidebar/rows/BotRow'
import type { SidebarThread } from '@/components/sidebar/threads/thread-record'
import { threadListTitle } from '@/components/sidebar/threads/unified/thread-list-title'
import { useUnifiedThreads } from '@/components/sidebar/threads/unified/unified-threads-store'
import { useTranslate } from '@/i18n/use-translate'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import type { Bot } from '#shared/bot-types'
import type { FolderWorkspace } from '#shared/folder-workspaces/folder-workspace-types'
import { byUrgency, threadTone } from './thread-tone'
import { useFrontSession } from './use-front-session'

type Tone = 'busy' | 'good' | 'needs' | 'failed' | 'quiet'
const TONES: Record<Tone, string> = {
  busy: 'bg-(--studio-running) text-agent-working-text',
  good: 'bg-status-success/12 text-status-success',
  needs: 'bg-agent-question/12 text-agent-question-text',
  failed: 'bg-destructive/12 text-destructive',
  quiet: 'bg-foreground/7 text-foreground'
}

function AgentRow({
  picture,
  name,
  detail,
  line,
  state,
  tone,
  active = false,
  onOpen
}: {
  picture: React.ReactNode
  name: string
  detail: string
  line: React.ReactNode
  state: string
  tone: Tone
  active?: boolean
  onOpen: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      className="flex w-full items-center gap-3 px-3 py-1.5 text-left outline-none hover:bg-foreground/4 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      onClick={onOpen}
    >
      <span className="flex size-8 shrink-0 items-center justify-center">{picture}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[13px] font-semibold">{name}</span>
          <span className="max-w-1/2 shrink-0 truncate text-xs text-muted-foreground">
            {detail}
          </span>
        </span>
        {line ? <span className="truncate text-xs">{line}</span> : null}
      </span>
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs',
          TONES[tone]
        )}
      >
        {tone === 'good' ? <Check className="size-3" aria-hidden /> : null}
        {state}
      </span>
    </button>
  )
}

function BotAgentRow({ bot, home }: { bot: Bot; home: FolderWorkspace }): React.JSX.Element {
  const t = useTranslate()
  const { status, down, description, line, limit, now, attentionCount, failed } = useBotRowDetails(
    bot,
    home
  )
  const [state, tone]: [string, Tone] = down
    ? [
        down === 'connecting'
          ? t('studio.connecting', 'Connecting')
          : t('studio.offline', 'Offline'),
        'quiet'
      ]
    : attentionCount > 0 || status === 'permission'
      ? [t('sidebar.cardSlot.needsYou', 'Needs you'), 'needs']
      : bot.paused
        ? [t('bots.row.paused', 'Paused'), 'quiet']
        : limit
          ? [usageLimitStopMeta(t, limit.stop), 'needs']
          : status === 'working'
            ? [t('sidebar.cardSlot.working', 'Working'), 'busy']
            : failed
              ? [t('auto.components.AgentStateDot.failed', 'Failed'), 'failed']
              : [t('bots.row.idle', 'Idle'), 'quiet']
  return (
    <AgentRow
      picture={<BotAvatar bot={bot} className="size-8 rounded-md text-sm" />}
      name={bot.name}
      detail={t('studio.bot', 'Bot')}
      line={
        <BotRowLineText
          line={line}
          limit={limit}
          fallback={description}
          now={now}
          down={down}
          quietPlace
        />
      }
      state={state}
      tone={tone}
      onOpen={() => openBotFromSidebar(bot, () => {})}
    />
  )
}

function WorkerRow({
  thread,
  active,
  onOpen
}: {
  thread: SidebarThread
  active: boolean
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const tone = threadTone(thread)
  const done = activityThreadStatusId(thread) === 'done'
  const copy = activityThreadRowCopy(thread, t)
  const state = threadAgentStateLabel(thread, t)
  return (
    <AgentRow
      picture={<AgentIcon agent={agentTypeToIconAgent(thread.agentType)} size={20} />}
      name={threadListTitle(thread.paneTitle, t) || t('threads.newChat', 'New chat')}
      detail={thread.repo?.displayName ?? copy.workspaceLabel}
      line={copy.statusLine === state ? '' : copy.statusLine}
      state={state}
      tone={
        tone === 'needs' || tone === 'failed'
          ? tone
          : done
            ? 'good'
            : tone === 'waiting'
              ? 'busy'
              : 'quiet'
      }
      active={active}
      onOpen={onOpen}
    />
  )
}

function BotRows(): React.JSX.Element {
  const { savedEntries } = useBotWindowScopedLists(false)
  return (
    <>
      {savedEntries.map((entry) =>
        entry.kind === 'bot' ? (
          <BotAgentRow key={entry.id} bot={entry.bot} home={entry.home} />
        ) : null
      )}
    </>
  )
}

/** Every bot, then the agents in open sessions, with the state Orca has for each. */
export default function StudioAgentsPanel(): React.JSX.Element {
  const t = useTranslate()
  const bots = useBotsEnabled()
  const threads = useUnifiedThreads((state) => state.threads)
  const open = useUnifiedThreads((state) => state.actions?.open)
  const front = useFrontSession()
  return (
    <section
      data-look-panel=""
      className="flex max-h-[36%] w-0 min-w-full shrink-0 flex-col overflow-hidden"
    >
      <h2 className="flex h-(--app-header-height) shrink-0 items-center border-b border-border px-3 text-[13px] font-semibold">
        {t('studio.agents', 'Bots and workers')}
      </h2>
      <div className="min-h-0 divide-y divide-border overflow-y-auto scrollbar-sleek">
        {bots ? <BotRows /> : null}
        {threads.toSorted(byUrgency).map((thread) => (
          <WorkerRow
            key={thread.paneKey}
            thread={thread}
            active={thread.paneKey === front?.paneKey}
            onOpen={() => open?.(thread)}
          />
        ))}
      </div>
    </section>
  )
}
