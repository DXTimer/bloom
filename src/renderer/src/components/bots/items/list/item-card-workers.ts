// What an item's hover card has to say of its workers: the link the bot's host sends, and over it
// what the worker itself reports now.
import type { WorkerCardState } from '../../answer-card/worker-card-state'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import { botItemLinksOnePerChain, type BotItemLinkView } from '#shared/bots/items/bot-items'

export type ItemWorker = Extract<BotItemLinkView, { kind: 'dispatch' }>
export type ItemWorkerStatus = Pick<
  AgentStatusEntry,
  'state' | 'turnStartedAt' | 'stateStartedAt' | 'orchestration'
>

export const itemWorkers = (links: readonly BotItemLinkView[]): ItemWorker[] =>
  botItemLinksOnePerChain(links).filter((link): link is ItemWorker => link.kind === 'dispatch')

export const itemWorkerDispatch = (worker: ItemWorker): string => worker.latest ?? worker.ref

/** Its own report, unless its pane has gone on to other work. */
export function ownWorkerStatus<T extends ItemWorkerStatus>(
  worker: ItemWorker,
  status: T | undefined
): T | undefined {
  const dispatch = status?.orchestration?.dispatchId
  return dispatch === undefined || dispatch === itemWorkerDispatch(worker) ? status : undefined
}

export function itemWorkerState(
  worker: ItemWorker,
  status: ItemWorkerStatus | undefined
): WorkerCardState | { kind: 'unknown' } {
  if (status?.state === 'blocked' || status?.state === 'waiting') {
    return { kind: 'needs-you' }
  }
  switch (worker.state) {
    case 'completed':
    case 'missing':
      return { kind: 'finished', at: worker.settledAt ?? undefined }
    case 'failed':
    case 'stopped':
      return { kind: 'failed' }
    case 'working':
    case 'unknown':
      break
  }
  if (status?.state === 'working') {
    return { kind: 'working', since: status.turnStartedAt ?? status.stateStartedAt }
  }
  if (worker.state === 'unknown') {
    return { kind: 'unknown' }
  }
  return worker.idle || status || worker.startedAt === null
    ? { kind: 'idle' }
    : { kind: 'working', since: worker.startedAt }
}

/** What happens with the item now, as far as its workers say: places in `workers`. */
export type ItemCardNews =
  | { kind: 'asks'; at: number }
  | { kind: 'busy'; at: readonly number[] }
  /** Still open on a server that cannot be reached: nobody knows whether it works. */
  | { kind: 'lost'; at: number }

/** Who waits on the owner, else who is busy; null when none has news and the item speaks for itself. */
export function itemCardNews(
  workers: readonly ItemWorker[],
  statuses: readonly (ItemWorkerStatus | undefined)[],
  isOutOfReach: (worker: ItemWorker) => boolean
): ItemCardNews | null {
  const states = workers.map((worker, at) => itemWorkerState(worker, statuses[at]).kind)
  const asks = states.indexOf('needs-you')
  if (asks !== -1) {
    return { kind: 'asks', at: asks }
  }
  const open = states.flatMap((kind, at) => (kind === 'working' ? [at] : []))
  const busy = open.filter((at) => {
    const worker = workers[at]
    return worker && !isOutOfReach(worker)
  })
  const [lost] = open
  return busy.length > 0
    ? { kind: 'busy', at: busy }
    : lost === undefined
      ? null
      : { kind: 'lost', at: lost }
}
