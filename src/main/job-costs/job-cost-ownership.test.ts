import { afterEach, describe, expect, it } from 'vitest'
import { JobCostLedger, type LedgerDispatch, type LedgerTurn } from './job-cost-ledger'
import { jobCost, type JobCostNames } from './job-cost-totals'
import {
  ownerOfTurn,
  type JobDispatchFacts,
  type JobOwnership,
  type JobOwnershipReads,
  type JobTurnOpener
} from './job-turn-ownership'
import { usageByTurn } from './usage-by-turn'

const names: JobCostNames = { agent: () => null, serverAgent: () => null, task: () => null }
const noRate = () => null

type Said = {
  id: string
  chat: string
  at: number
  end: number
  usd: number
  opener: JobTurnOpener
}

const ledgers: JobCostLedger[] = []
afterEach(() => ledgers.splice(0).forEach((ledger) => ledger.close()))

/** Runs turns through the real ownership rules into a real ledger, in the order given. */
async function ledgerOf(
  turns: readonly Said[],
  dispatches: readonly (JobDispatchFacts & { chat: string })[]
): Promise<JobCostLedger> {
  const ledger = JobCostLedger.open(':memory:')
  ledgers.push(ledger)
  const reads: JobOwnershipReads = {
    turnAt: async (chat, at) =>
      ledger.turnsOfSession(chat).findLast((turn) => turn.startedAt <= at) ?? null,
    turn: async (chat, id) => ledger.turn(chat, id),
    dispatch: (id) => dispatches.find((dispatch) => dispatch.dispatchId === id) ?? null,
    dispatchOfMessage: () => null,
    dispatchOf: ({ sessionId }, at) =>
      dispatches.findLast(({ chat, createdAt }) => chat === sessionId && createdAt <= at)
        ?.dispatchId ?? null
  }
  const last = new Map<string, JobOwnership>()
  for (const { id, chat, at, end, usd, opener } of turns) {
    const turn = { turnItemId: id, userItemId: null, opener, startedAt: at, endedAt: end }
    const { jobId, dispatchId } = await ownerOfTurn(chat, turn, last.get(chat) ?? null, reads)
    last.set(chat, { jobId, dispatchId })
    const row: LedgerTurn = {
      sessionId: chat,
      turnItemId: id,
      jobId,
      dispatchId,
      userItemId: null,
      startedAt: at,
      endedAt: end,
      billing: 'money',
      usd,
      tokens: 1
    }
    ledger.putTurns([row])
    if (dispatchId && !ledger.dispatch(dispatchId)) {
      const facts = reads.dispatch(dispatchId)
      const worker: LedgerDispatch = {
        dispatchId,
        jobId,
        workerId: facts?.retryOf ?? dispatchId,
        parentId: facts?.creatorDispatchId ?? null,
        sessionId: chat,
        retry: Boolean(facts?.retryOf),
        place: null,
        startedAt: at,
        endedAt: end,
        billing: null,
        usd: null,
        tokens: null,
        remote: null
      }
      ledger.putDispatch(worker)
    }
  }
  return ledger
}

const costOf = (ledger: JobCostLedger, jobId: string) =>
  jobCost(
    jobId,
    { turns: ledger.turnsOfJob(jobId), dispatches: ledger.dispatchesOfJob(jobId) },
    noRate,
    names
  )

const person: JobTurnOpener = { kind: 'person' }
const task = (dispatchId: string): JobTurnOpener => ({ kind: 'task', dispatchId })
const mailFrom = (chat: string, at: number): JobTurnOpener => ({
  kind: 'mail',
  messageIds: [],
  senders: [{ address: `orca_session_id:${chat}`, sessionId: chat }],
  dispatchId: null,
  at
})
const started = (dispatchId: string, chat: string, by: string, at: number) => ({
  dispatchId,
  chat,
  retryOf: null,
  creatorSessionId: by,
  creatorDispatchId: null,
  createdAt: at
})

describe('job ownership', () => {
  it('keeps two overlapping jobs of one chat apart, counting each turn once', async () => {
    const ledger = await ledgerOf(
      [
        { id: 'a', chat: 'lead', at: 0, end: 10, usd: 1, opener: person },
        { id: 'w1', chat: 'one', at: 5, end: 60, usd: 10, opener: task('d1') },
        { id: 'b', chat: 'lead', at: 20, end: 30, usd: 2, opener: person },
        { id: 'w2', chat: 'two', at: 25, end: 50, usd: 20, opener: task('d2') },
        // The first job's worker reports after the second job began.
        { id: 'c', chat: 'lead', at: 61, end: 70, usd: 4, opener: mailFrom('one', 61) },
        { id: 'd', chat: 'lead', at: 71, end: 80, usd: 8, opener: mailFrom('two', 71) }
      ],
      [started('d1', 'one', 'lead', 5), started('d2', 'two', 'lead', 25)]
    )
    expect(costOf(ledger, 'lead:a')).toMatchObject({
      amounts: [{ kind: 'money', usd: 15 }],
      agentCount: 2,
      workedMs: 69,
      lastTurnItemId: 'c'
    })
    expect(costOf(ledger, 'lead:b')).toMatchObject({
      amounts: [{ kind: 'money', usd: 30 }],
      agentCount: 2,
      lastTurnItemId: 'd'
    })
  })

  it('counts a worker of a worker and a second try with the job that began them', async () => {
    const ledger = await ledgerOf(
      [
        { id: 'a', chat: 'lead', at: 0, end: 90, usd: 1, opener: person },
        { id: 'w1', chat: 'one', at: 5, end: 10, usd: 2, opener: task('d1') },
        { id: 'w2', chat: 'again', at: 12, end: 80, usd: 4, opener: task('d2') },
        { id: 'w3', chat: 'deep', at: 20, end: 40, usd: 8, opener: task('d3') }
      ],
      [
        started('d1', 'one', 'lead', 5),
        // A retry may be started from anywhere; it stays with the first try's job.
        { ...started('d2', 'again', 'elsewhere', 12), retryOf: 'd1' },
        started('d3', 'deep', 'again', 20)
      ]
    )
    const cost = costOf(ledger, 'lead:a')
    expect(cost?.amounts).toEqual([{ kind: 'money', usd: 15 }])
    expect(cost?.agents.map(({ key, tries }) => [key, tries])).toEqual([
      ['lead', 1],
      ['d1', 2],
      ['d3', 1]
    ])
  })

  it('makes a message typed in a worker chat its own job', async () => {
    const ledger = await ledgerOf(
      [
        { id: 'a', chat: 'lead', at: 0, end: 10, usd: 1, opener: person },
        { id: 'w1', chat: 'one', at: 5, end: 10, usd: 2, opener: task('d1') },
        { id: 'x', chat: 'one', at: 20, end: 30, usd: 4, opener: person }
      ],
      [started('d1', 'one', 'lead', 5)]
    )
    expect(costOf(ledger, 'lead:a')?.amounts).toEqual([{ kind: 'money', usd: 3 }])
    expect(costOf(ledger, 'one:x')?.amounts).toEqual([{ kind: 'money', usd: 4 }])
  })

  it('replaces a turn counted again, and deletes a job whole with its chat', async () => {
    const ledger = await ledgerOf(
      [
        { id: 'a', chat: 'lead', at: 0, end: 10, usd: 1, opener: person },
        { id: 'w1', chat: 'one', at: 5, end: 10, usd: 2, opener: task('d1') },
        { id: 'x', chat: 'one', at: 20, end: 30, usd: 4, opener: person }
      ],
      [started('d1', 'one', 'lead', 5)]
    )
    ledger.putTurns([{ ...ledger.turn('lead', 'a')!, usd: 1.5 }])
    expect(costOf(ledger, 'lead:a')?.amounts).toEqual([{ kind: 'money', usd: 3.5 }])
    ledger.forgetChats(['lead'])
    expect(ledger.turnsOfJob('lead:a')).toEqual([])
    expect(ledger.dispatchesOfJob('lead:a')).toEqual([])
    expect(costOf(ledger, 'one:x')?.amounts).toEqual([{ kind: 'money', usd: 4 }])
  })

  it('says part is unknown instead of leaving it out silently', async () => {
    const ledger = await ledgerOf(
      [
        { id: 'a', chat: 'lead', at: 0, end: 10, usd: 1, opener: person },
        { id: 'w1', chat: 'one', at: 5, end: 10, usd: 2, opener: task('d1') }
      ],
      [started('d1', 'one', 'lead', 5)]
    )
    ledger.putTurns([{ ...ledger.turn('one', 'w1')!, usd: null, tokens: null }])
    expect(costOf(ledger, 'lead:a')).toMatchObject({
      amounts: [{ kind: 'money', usd: 1 }],
      unknown: true
    })
  })
})

it('puts every request in one turn, late background work included', () => {
  const spend = usageByTurn(
    [
      { turnItemId: 'a', turnId: 'ta', startedAt: 100 },
      { turnItemId: 'b', turnId: 'tb', startedAt: 200 }
    ],
    [
      { at: 50, usd: 100, tokens: 1, turnId: null },
      { at: 100, usd: 1, tokens: 1, turnId: null },
      { at: 199, usd: 2, tokens: 1, turnId: null },
      { at: 200, usd: 4, tokens: 1, turnId: null },
      { at: 250, usd: 8, tokens: 1, turnId: 'ta' }
    ]
  )
  expect([spend.get('a')?.usd, spend.get('b')?.usd]).toEqual([11, 4])
})
