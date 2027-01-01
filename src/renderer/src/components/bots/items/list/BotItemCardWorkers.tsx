// The workers in an item's hover card, as the card of a worker in the Bots list says them.
import { useCallback, useState } from 'react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { useTranslate } from '@/i18n/use-translate'
import { botTarget } from '@/lib/bot-hosts'
import { useShallow } from '@/store/shallow'
import type { AppState } from '@/store/types'
import { useAppStoreKeyWhen } from '@/store/use-app-store-keys'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import type { Bot } from '#shared/bot-types'
import { botItemWorkerRow } from '#shared/bots/items/bot-item-link-rows'
import { ChatCardBody, LastMessage, TerminalCardBody } from '../../answer-card/AgentCardBody'
import { ServerSign, useServerWords } from '../../answer-card/ServerSign'
import { statusOfDispatch } from '../../answer-card/status-of-dispatch'
import { useWorkerPlace } from '../../answer-card/use-worker-place'
import type { WorkerCardState } from '../../answer-card/worker-card-state'
import { lastStatusMessage } from '../../answer-card/worker-last-message'
import { useWorkerServer } from '../../answer-card/worker-server'
import { useReachedState, useWorkerChatTarget } from '../../answer-card/WorkerCard'
import { useNativeChatMessageTimeLabel } from '@/components/native-chat/messages/rows/NativeChatMessageTimestamp'
import { useWorkerStateWords, WorkerStateGlyph } from '../../answer-card/WorkerCardStateLine'
import { WorkerResourceWords } from '../../answer-card/WorkerResources'
import { botChatTreeWorkerOpen } from '../../chat-tree/BotChatTreeWorkerRow'
import {
  ITEM_CARD_WORKERS,
  itemWorkerDispatch,
  itemWorkerState,
  orderItemWorkers,
  ownWorkerStatus,
  type ItemWorker
} from './item-card-workers'

const MORE_STEP = 8
const NO_STATUSES: (AgentStatusEntry | undefined)[] = []

function statusOfWorker(
  worker: ItemWorker,
  statuses: AppState['agentStatusByPaneKey']
): AgentStatusEntry | undefined {
  if (worker.paneKey) {
    return ownWorkerStatus(worker, statuses.get(worker.paneKey))
  }
  // A paired server's worker: the bot's host has no pane of it, its own server's status names its work.
  const isOpen = worker.state === 'working' || worker.state === 'unknown'
  return worker.hostEnvironmentId && isOpen
    ? statusOfDispatch(statuses, itemWorkerDispatch(worker))
    : undefined
}

/** What each worker of an item reports now, by its place in `workers`. */
export function useItemWorkerStatuses(
  workers: readonly ItemWorker[]
): readonly (AgentStatusEntry | undefined)[] {
  return useAppStoreKeyWhen(
    workers.length > 0,
    'agentStatusByPaneKey',
    useShallow(
      useCallback(
        (statuses: AppState['agentStatusByPaneKey']) =>
          workers.map((worker) => statusOfWorker(worker, statuses)),
        [workers]
      )
    ),
    NO_STATUSES
  )
}

function CardWorker({
  bot,
  worker,
  status,
  isAlone,
  onClose
}: {
  bot: Bot
  worker: ItemWorker
  status: AgentStatusEntry | undefined
  isAlone: boolean
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { hostEnvironmentId, host, report, reason } = worker
  const paneKey = status?.paneKey ?? worker.paneKey
  const sessionId = paneKey ? chatPaneKeySessionId(paneKey) : null
  const elsewhere = useWorkerChatTarget(paneKey, status?.worktreeId)
  const target = hostEnvironmentId ? elsewhere : botTarget(bot)
  const place = useWorkerPlace({
    ownHostId: bot.hostId,
    hostEnvironmentId,
    hostName: host,
    worktreeId: status?.worktreeId
  })
  const server = useWorkerServer(place)
  const known = itemWorkerState(worker, status)
  const state = useReachedState(
    known.kind === 'unknown'
      ? { kind: 'other', words: t('bots.chats.statusUnknown', 'Status unknown') }
      : known,
    server
  )
  const open = botChatTreeWorkerOpen(bot, botItemWorkerRow(worker))
  const onOpen = (): void => {
    onClose()
    open?.()
  }
  const isOver = state.kind === 'finished' || state.kind === 'failed'
  const head = (shown: WorkerCardState): React.JSX.Element => (
    <WorkerHead
      worker={worker}
      state={shown}
      server={server}
      heardAt={status?.updatedAt}
      onOpen={open ? onOpen : undefined}
      resources={
        !isOver && target?.kind === 'local' && (sessionId || paneKey) ? (
          <WorkerResourceWords sessionId={sessionId} paneKey={paneKey} />
        ) : null
      }
    />
  )
  const said = (status && lastStatusMessage(status)) || report?.subject || reason || ''
  return (
    <li
      data-item-card-worker={state.kind}
      className={
        isAlone
          ? 'space-y-1 border-t border-border pt-2'
          : 'space-y-1 border-t border-border pt-2 [&_[data-answer-card-message]]:line-clamp-2'
      }
    >
      {sessionId && target ? (
        <ChatCardBody
          key={sessionId}
          target={target}
          sessionId={sessionId}
          fallback={said}
          onOpenChat={onOpen}
        >
          {(now) => head(now === 'asks' ? { kind: 'needs-you' } : state)}
        </ChatCardBody>
      ) : (
        <>
          {head(state)}
          {status ? (
            <TerminalCardBody entry={status} asks={state.kind === 'needs-you'} onOpen={onOpen} />
          ) : (
            <LastMessage text={said} />
          )}
        </>
      )}
    </li>
  )
}

function WorkerHead({
  worker,
  state,
  server,
  heardAt,
  onOpen,
  resources
}: {
  worker: ItemWorker
  state: WorkerCardState
  server: ReturnType<typeof useWorkerServer>
  heardAt: number | undefined
  onOpen: (() => void) | undefined
  resources: React.ReactNode
}): React.JSX.Element {
  const stateWords = useWorkerStateWords(state)
  const fullTime = useNativeChatMessageTimeLabel(state.kind === 'finished' ? state.at : null)
  const serverWords = useServerWords(server, {
    isWorking: state.kind === 'working',
    workerHeardAt: heardAt
  })
  return (
    <>
      <div className="flex items-start gap-2">
        <span className="flex h-5 shrink-0 items-center">
          <AgentTypeIcon agentType={worker.agent ?? null} size={14} />
        </span>
        <button
          type="button"
          disabled={!onOpen}
          onClick={onOpen}
          className="line-clamp-2 min-w-0 flex-1 rounded-sm text-left text-[13px] leading-5 font-medium text-foreground outline-none [overflow-wrap:anywhere] enabled:hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {worker.title ?? worker.ref}
        </button>
        <span className="flex h-5 shrink-0 items-center gap-1.5">
          {server ? <ServerSign server={server} /> : null}
          <WorkerStateGlyph state={state} />
        </span>
      </div>
      <div className="space-y-0.5 text-xs leading-4 text-muted-foreground">
        <div className="flex flex-wrap gap-x-2.5">
          <span title={fullTime ?? undefined}>{stateWords}</span>
          {resources}
        </div>
        {serverWords ? <p className="[overflow-wrap:anywhere]">{serverWords}</p> : null}
      </div>
    </>
  )
}

/** The workers of an item: who waits or is busy first. They keep the order the card opened with, so
 *  none moves from under the pointer. */
export function BotItemCardWorkers({
  bot,
  workers,
  statuses,
  onClose
}: {
  bot: Bot
  workers: readonly ItemWorker[]
  /** By the place in `workers`. */
  statuses: readonly (AgentStatusEntry | undefined)[]
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [shown, setShown] = useState(ITEM_CARD_WORKERS)
  const [order] = useState(() =>
    orderItemWorkers(workers, (worker) => statuses[workers.indexOf(worker)]).map(({ ref }) => ref)
  )
  const place = new Map(order.map((ref, at) => [ref, at]))
  // One started meanwhile comes behind the others.
  const listed = workers
    .map((worker, at) => ({ worker, status: statuses[at] }))
    .sort(
      (a, b) =>
        (place.get(a.worker.ref) ?? order.length) - (place.get(b.worker.ref) ?? order.length)
    )
  const more = listed.length - shown
  return (
    <ul className="space-y-2">
      {listed.slice(0, shown).map(({ worker, status }) => (
        <CardWorker
          key={worker.ref}
          bot={bot}
          worker={worker}
          status={status}
          isAlone={listed.length === 1}
          onClose={onClose}
        />
      ))}
      {more > 0 ? (
        <li className="border-t border-border pt-1.5">
          <button
            type="button"
            className="-mx-1 rounded-sm px-1 text-xs leading-5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            onClick={() => setShown((count) => count + MORE_STEP)}
          >
            {t('bots.items.card.moreWorkers', '{{count}} more', { count: more })}
          </button>
        </li>
      ) : null}
    </ul>
  )
}
