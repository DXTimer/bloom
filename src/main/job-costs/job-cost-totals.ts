import type {
  JobCost,
  JobCostAgent,
  JobCostAmount,
  JobCostProvider,
  JobCostSum,
  RemoteWorkerCost
} from '#shared/job-costs/job-cost'
import type { LedgerDispatch, LedgerTurn } from './job-cost-ledger'

export const MONEY = 'money'

/** Dollars one percent of a sign-in's 5-hour limit is worth for a job; 0 when its meter did not
 *  move; null when that is not known. */
export type LimitRate = (jobId: string, billing: string) => number | null

type Part = { jobId: string; billing: string | null; usd: number | null }

export function providerOfBilling(billing: string): JobCostProvider | null {
  const [provider] = billing.split('|')
  return provider === 'claude' || provider === 'codex' ? provider : null
}

function amountOf({ jobId, billing, usd }: Part, rate: LimitRate): JobCostAmount | null {
  if (billing === null || usd === null) {
    return null
  }
  if (billing === MONEY) {
    return { kind: 'money', usd }
  }
  const provider = providerOfBilling(billing)
  const usdPerPercent = provider && rate(jobId, billing)
  return provider === null || usdPerPercent === null
    ? null
    : {
        kind: 'limit',
        provider,
        place: null,
        percent: usdPerPercent === 0 ? 0 : usd / usdPerPercent
      }
}

/** Each provider's limit and each computer's sign-in stays an amount of its own. */
export function sumJobCosts(sums: readonly JobCostSum[]): JobCostSum {
  const amounts = new Map<string, JobCostAmount>()
  for (const amount of sums.flatMap((sum) => sum.amounts)) {
    const key = amount.kind === 'money' ? MONEY : `${amount.provider}|${amount.place ?? ''}`
    const known = amounts.get(key)
    if (known?.kind === 'money' && amount.kind === 'money') {
      amounts.set(key, { ...known, usd: known.usd + amount.usd })
    } else if (known?.kind === 'limit' && amount.kind === 'limit') {
      amounts.set(key, { ...known, percent: known.percent + amount.percent })
    } else {
      amounts.set(key, amount)
    }
  }
  return { amounts: [...amounts.values()], unknown: sums.some((sum) => sum.unknown) }
}

const costOfPart = (part: Part, rate: LimitRate): JobCostSum => {
  const amount = amountOf(part, rate)
  return { amounts: amount ? [amount] : [], unknown: amount === null }
}

function remoteCost(remote: RemoteWorkerCost, place: string | null): JobCostSum {
  return {
    unknown: remote.unknown,
    amounts: remote.amounts.map((amount) =>
      amount.kind === 'limit' ? { ...amount, place: amount.place ?? place } : amount
    )
  }
}

/** A chat worker's cost is in its turns, so its Dispatch row, which names the chat, adds nothing. */
function costOfDispatch(dispatch: LedgerDispatch, rate: LimitRate): JobCostSum {
  if (dispatch.remote) {
    return remoteCost(dispatch.remote, dispatch.place)
  }
  return dispatch.sessionId !== null ? { amounts: [], unknown: false } : costOfPart(dispatch, rate)
}

type Span = { startedAt: number; endedAt: number | null }

/** Time during which at least one agent worked; side by side counts once, waiting not at all. */
export function workedMs(spans: readonly Span[]): number {
  let total = 0
  let until = Number.NEGATIVE_INFINITY
  for (const { startedAt, endedAt } of [...spans].sort((a, b) => a.startedAt - b.startedAt)) {
    const end = endedAt ?? startedAt
    total += Math.max(0, end - Math.max(startedAt, until))
    until = Math.max(until, end)
  }
  return total
}

export type JobRows = { turns: readonly LedgerTurn[]; dispatches: readonly LedgerDispatch[] }

type AgentRows = { key: string; lead: boolean; turns: LedgerTurn[]; dispatches: LedgerDispatch[] }

/** A second try and a follow-up stay the same worker. */
function agentRowsOf(rootSessionId: string | null, { turns, dispatches }: JobRows): AgentRows[] {
  const agents = new Map<string, AgentRows>()
  const agent = (key: string, lead: boolean): AgentRows => {
    const known = agents.get(key) ?? { key, lead, turns: [], dispatches: [] }
    agents.set(key, known)
    return known
  }
  const byId = new Map(dispatches.map((dispatch) => [dispatch.dispatchId, dispatch]))
  const bySession = new Map(dispatches.map((dispatch) => [dispatch.sessionId, dispatch]))
  for (const turn of turns) {
    const lead = turn.sessionId === rootSessionId
    const dispatch = lead
      ? undefined
      : (turn.dispatchId && byId.get(turn.dispatchId)) || bySession.get(turn.sessionId)
    agent(dispatch?.workerId ?? turn.sessionId, lead).turns.push(turn)
  }
  for (const dispatch of dispatches) {
    agent(dispatch.workerId, false).dispatches.push(dispatch)
  }
  return [...agents.values()].sort((a, b) => Number(b.lead) - Number(a.lead))
}

export type JobCostNames = {
  agent: (sessionId: string) => string | null
  task: (dispatchId: string) => string | null
}

export function agentCosts(
  rootSessionId: string | null,
  rows: JobRows,
  rate: LimitRate,
  names: JobCostNames
): JobCostAgent[] {
  return agentRowsOf(rootSessionId, rows).map(({ key, lead, turns, dispatches }) => {
    const latest = dispatches.at(-1)
    const sessionId = turns.at(-1)?.sessionId ?? latest?.sessionId ?? null
    return {
      key,
      role: lead ? 'lead' : 'worker',
      name: sessionId ? names.agent(sessionId) : null,
      task: latest ? names.task(latest.dispatchId) : null,
      tries: 1 + dispatches.filter((dispatch) => dispatch.retry).length,
      place: latest?.place ?? null,
      agents: dispatches.reduce((most, { remote }) => Math.max(most, remote?.agents ?? 1), 1),
      ...sumJobCosts([
        ...turns.map((turn) => costOfPart(turn, rate)),
        ...dispatches.map((dispatch) => costOfDispatch(dispatch, rate))
      ])
    }
  })
}

export const agentCountOf = (agents: readonly Pick<JobCostAgent, 'agents'>[]) =>
  agents.reduce((sum, agent) => sum + agent.agents, 0)

export const isRunning = ({ turns, dispatches }: JobRows) =>
  [...turns, ...dispatches].some((part) => part.endedAt === null)

/** Null while the ledger does not hold the job's first turn. */
export function jobCost(
  jobId: string,
  rows: JobRows,
  rate: LimitRate,
  names: JobCostNames
): JobCost | null {
  const root = rows.turns.find((turn) => `${turn.sessionId}:${turn.turnItemId}` === jobId)
  if (!root) {
    return null
  }
  const last = rows.turns.findLast((turn) => turn.sessionId === root.sessionId) ?? root
  const agents = agentCosts(root.sessionId, rows, rate, names)
  return {
    jobId,
    running: isRunning(rows),
    agentCount: agentCountOf(agents),
    workedMs: workedMs([...rows.turns, ...rows.dispatches]),
    agents,
    endedAt: last.endedAt ?? last.startedAt,
    lastTurnItemId: last.turnItemId,
    lastUserItemId: last.userItemId,
    ...sumJobCosts(agents)
  }
}
