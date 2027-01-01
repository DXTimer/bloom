import { expect, it } from 'vitest'
import {
  itemCardNews,
  itemWorkers,
  itemWorkerState,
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

it('tells who asks, else who is busy, and never of a finished worker', () => {
  const asks = { state: 'waiting', stateStartedAt: 5 } as const
  const done = worker('done', { state: 'completed', settledAt: 100 })
  const failed = worker('failed', { state: 'failed', settledAt: 50 })
  const rests = worker('rests', { idle: true })
  const far = worker('far', { hostEnvironmentId: 'off' })
  const isOff = ({ hostEnvironmentId }: ItemWorker): boolean => hostEnvironmentId === 'off'
  const news = (workers: ItemWorker[], statuses: (typeof asks | undefined)[] = []) =>
    itemCardNews(workers, statuses, isOff)
  expect(news([worker('a'), done, worker('b')], [undefined, undefined, asks])).toEqual({
    kind: 'asks',
    at: 2
  })
  expect(news([done, worker('a'), far, worker('b')])).toEqual({ kind: 'busy', at: [1, 3] })
  expect(news([done, far])).toEqual({ kind: 'lost', at: 1 })
  expect(news([done, failed, rests])).toBeNull()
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
