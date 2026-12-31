/** One priced request of an agent; `usd` is null where the model has no list price. */
export type PricedRequest = { at: number; usd: number | null; turnId: string | null }

export type TurnSpend = { usd: number; unpriced: boolean; requests: number }

export type CountedTurn = { turnItemId: string; turnId: string; startedAt: number }

/** Puts each request in one turn: the one its provider names, else the newest that had begun. */
export function usageByTurn(
  turns: readonly CountedTurn[],
  requests: readonly PricedRequest[]
): Map<string, TurnSpend> {
  const spend = new Map<string, TurnSpend>(
    turns.map(({ turnItemId }) => [turnItemId, { usd: 0, unpriced: false, requests: 0 }])
  )
  const named = new Map(turns.map((turn) => [turn.turnId, turn]))
  const inOrder = [...turns].sort((a, b) => a.startedAt - b.startedAt)
  for (const { at, usd, turnId } of requests) {
    const turn =
      (turnId !== null ? named.get(turnId) : undefined) ??
      inOrder.findLast(({ startedAt }) => startedAt <= at)
    const into = turn && spend.get(turn.turnItemId)
    if (into) {
      into.requests += 1
      into.usd += usd ?? 0
      into.unpriced ||= usd === null
    }
  }
  return spend
}
