import { expect, it } from 'vitest'
import {
  itemWorkers,
  itemWorkerState,
  orderItemWorkers,
  ownWorkerStatus,
  type ItemWorker
} from './item-card-workers'

const worker = (ref: string, fields: Partial<ItemWorker> = {}): ItemWorker => ({
  kind: 'dispatch',
  ref,
  latest: null,
  title: ref,
  state: 'working',
  host: null,
  startedAt: 10,
  settledAt: null,
  report: null,
  pr: null,
  ...fields
})

it('lists who waits on the owner, then the busy ones, then the rest, newest first', () => {
  const workers = [
    worker('done-old', { state: 'completed', settledAt: 100 }),
    worker('done-new', { state: 'completed', settledAt: 200 }),
    worker('failed', { state: 'failed', settledAt: 50 }),
    worker('idle', { idle: true }),
    worker('busy-old', { startedAt: 1 }),
    worker('busy-new', { startedAt: 2 }),
    worker('asks')
  ]
  const asks = { state: 'waiting', stateStartedAt: 5 } as const
  const order = orderItemWorkers(workers, ({ ref }) => (ref === 'asks' ? asks : undefined))
  expect(order.map(({ ref }) => ref)).toEqual([
    'asks',
    'busy-new',
    'busy-old',
    'idle',
    'failed',
    'done-new',
    'done-old'
  ])
})

it('counts a follow-up as the same worker', () => {
  const links = [worker('a', { latest: 'c' }), worker('b', { latest: 'c' }), worker('d')]
  expect(itemWorkers(links).map(({ ref }) => ref)).toEqual(['a', 'd'])
})

it('takes no word from a pane that went on to other work', () => {
  const orchestration = { taskId: 't', dispatchId: 'later' }
  const status = { state: 'working', stateStartedAt: 7, orchestration } as const
  expect(ownWorkerStatus(worker('first'), status)).toBeUndefined()
  expect(ownWorkerStatus(worker('first', { latest: 'later' }), status)).toBe(status)
})

it('never says finished or busy of a worker nobody can reach', () => {
  expect(itemWorkerState(worker('a', { state: 'unknown' }), undefined)).toEqual({ kind: 'unknown' })
  expect(itemWorkerState(worker('a', { state: 'stopped' }), undefined)).toEqual({ kind: 'failed' })
})
