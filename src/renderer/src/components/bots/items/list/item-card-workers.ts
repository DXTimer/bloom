// Which workers an item's hover card shows, and in what state: the link the bot's host sends, and over it
// what the worker itself reports now.
import type { WorkerCardState } from '../../answer-card/worker-card-state'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import { botItemLinksOnePerChain, type BotItemLinkView } from '#shared/bots/items/bot-items'

export type ItemWorker = Extract<BotItemLinkView, { kind: 'dispatch' }>
export type ItemWorkerStatus = Pick<
  AgentStatusEntry,
  'state' | 'turnStartedAt' | 'stateStartedAt' | 'orchestration'
>

export const ITEM_CARD_WORKERS = 3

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

const RANK = {
  'needs-you': 0,
  working: 1,
  unknown: 2,
  other: 2,
  idle: 3,
  failed: 4,
  finished: 5
} as const

/** Who waits on the owner, who is busy, then the rest; the newest first among equals. */
export function orderItemWorkers(
  workers: readonly ItemWorker[],
  statusOf: (worker: ItemWorker) => ItemWorkerStatus | undefined
): ItemWorker[] {
  const at = ({ settledAt, startedAt }: ItemWorker): number => settledAt ?? startedAt ?? 0
  return workers
    .map((worker) => ({ worker, rank: RANK[itemWorkerState(worker, statusOf(worker)).kind] }))
    .sort((a, b) => a.rank - b.rank || at(b.worker) - at(a.worker))
    .map(({ worker }) => worker)
}
