// Which job a turn belongs to. Every turn has exactly one, so adding up jobs never counts one twice.

export type JobTurnSender = { address: string; sessionId: string | null }

export type JobTurnOpener =
  /** The person, or what stands for one: an automation, a connector message, a card's answer. */
  | { kind: 'person' }
  | { kind: 'task'; dispatchId: string }
  /** `dispatchId` is the reader's own Dispatch, for a sender this computer does not know. */
  | {
      kind: 'mail'
      messageIds: readonly string[]
      senders: readonly JobTurnSender[]
      dispatchId: string | null
      at: number
    }
  /** Nobody asked anew: a restart's continuation, or a turn the agent's own background work opened. */
  | { kind: 'continues'; turnItemId: string | null }

export type JobTurn = {
  turnItemId: string
  userItemId: string | null
  opener: JobTurnOpener
  startedAt: number
  endedAt: number | null
}

export type JobOwnership = { jobId: string; dispatchId: string | null }

export type JobDispatchFacts = {
  dispatchId: string
  retryOf: string | null
  creatorSessionId: string | null
  creatorDispatchId: string | null
  createdAt: number
}

export type JobOwnershipReads = {
  /** The owner of the turn this chat was in at that time. */
  turnAt: (sessionId: string, at: number) => Promise<JobOwnership | null>
  turn: (sessionId: string, turnItemId: string) => Promise<JobOwnership | null>
  /** Null for a Dispatch another computer made; its work here is a job of its own. */
  dispatch: (dispatchId: string) => JobDispatchFacts | null
  /** The Dispatch whose worker wrote it, also one on a paired server. */
  dispatchOfMessage: (messageId: string) => string | null
  /** The newest Dispatch given to this chat or terminal by that time. */
  dispatchOf: (sender: JobTurnSender, at: number) => string | null
}

export const jobIdOfTurn = (sessionId: string, turnItemId: string) => `${sessionId}:${turnItemId}`
export const jobIdOfForeignDispatch = (dispatchId: string) => `dispatch:${dispatchId}`

const MAX_LINEAGE = 64

/** The job a Dispatch works for: the one whose turn started it; a second try stays with the first. */
export async function jobOfDispatch(
  dispatchId: string,
  reads: JobOwnershipReads
): Promise<string | null> {
  let id = dispatchId
  for (let step = 0; step < MAX_LINEAGE; step++) {
    const facts = reads.dispatch(id)
    if (!facts) {
      return jobIdOfForeignDispatch(id)
    }
    if (facts.retryOf && facts.retryOf !== id) {
      id = facts.retryOf
      continue
    }
    const started = facts.creatorSessionId
      ? await reads.turnAt(facts.creatorSessionId, facts.createdAt)
      : null
    if (started) {
      return started.jobId
    }
    if (!facts.creatorDispatchId || facts.creatorDispatchId === id) {
      return null
    }
    id = facts.creatorDispatchId
  }
  return null
}

async function ownerOfMail(
  opener: Extract<JobTurnOpener, { kind: 'mail' }>,
  reads: JobOwnershipReads
): Promise<JobOwnership | null> {
  for (const messageId of opener.messageIds) {
    const from = reads.dispatchOfMessage(messageId)
    const jobId = from ? await jobOfDispatch(from, reads) : null
    if (jobId) {
      return { jobId, dispatchId: null }
    }
  }
  for (const sender of opener.senders) {
    const named = /^dispatch:(.+)$/.exec(sender.address)?.[1] ?? null
    const dispatchId = named ?? reads.dispatchOf(sender, opener.at)
    const jobId = dispatchId ? await jobOfDispatch(dispatchId, reads) : null
    if (jobId) {
      return { jobId, dispatchId: null }
    }
    const turn = sender.sessionId ? await reads.turnAt(sender.sessionId, opener.at) : null
    if (turn) {
      return { jobId: turn.jobId, dispatchId: null }
    }
  }
  const { dispatchId } = opener
  const jobId = dispatchId ? await jobOfDispatch(dispatchId, reads) : null
  return jobId ? { jobId, dispatchId } : null
}

/** `previous` is the owner of the turn before this one in the same chat. */
export async function ownerOfTurn(
  sessionId: string,
  turn: JobTurn,
  previous: JobOwnership | null,
  reads: JobOwnershipReads
): Promise<JobOwnership> {
  const { opener } = turn
  const own = { jobId: jobIdOfTurn(sessionId, turn.turnItemId), dispatchId: null }
  switch (opener.kind) {
    case 'person':
      return own
    case 'task': {
      const jobId = await jobOfDispatch(opener.dispatchId, reads)
      return {
        jobId: jobId ?? jobIdOfForeignDispatch(opener.dispatchId),
        dispatchId: opener.dispatchId
      }
    }
    case 'mail': {
      const owner = await ownerOfMail(opener, reads)
      if (!owner) {
        return own
      }
      // A worker told more by its coordinator stays the same worker.
      return previous?.jobId === owner.jobId ? previous : owner
    }
    case 'continues': {
      const origin = opener.turnItemId ? await reads.turn(sessionId, opener.turnItemId) : null
      return origin ?? previous ?? own
    }
  }
}
