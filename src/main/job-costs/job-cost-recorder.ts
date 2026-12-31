// Writes chats' turns and Dispatches into the ledger. Reads only: chats, orchestration and the agents'
// own files are never changed, and a chat that can't be read leaves its figures as they were.
import { isOrcaSessionId } from '#shared/agent-session/identity/orca-session-address'
import type { AgentSessionConversationView } from '#shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import type { JobCostProvider, RemoteWorkerCost } from '#shared/job-costs/job-cost'
import type { JournalJobTurn } from '../native-chat/agent-session-journal/chat-reads/journal-domain-job-turns'
import { createCanonicalOrcaSessionResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import {
  readAgentSessionRecordStore,
  resolveLineageRunningSession
} from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { readWorkerResumeSession } from '../runtime/orchestration/db/dispatch-context/worker-follow-up-lineage'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { DispatchContextRow } from '../runtime/orchestration/db/orchestration-records'
import { readAgentRequests, type AgentConversation } from './agent-request-reader'
import type { JobCostLedger, LedgerDispatch, LedgerTurn } from './job-cost-ledger'
import {
  dispatchesCreatedByChat,
  dispatchesCreatedByWorker,
  dispatchFacts,
  dispatchOfSender,
  dispatchTime,
  environmentOfDispatch,
  firstDispatchOfWorker,
  isOpenDispatch
} from './job-dispatch-reads'
import { jobOfDispatch, ownerOfTurn, type JobOwnershipReads } from './job-turn-ownership'
import { usageByTurn } from './usage-by-turn'

const MAX_TURNS = 200
/** Turns before the last few are settled: their files and mail no longer change. */
const RECOUNTED_TURNS = 3

export type JobCostRecorderDeps = {
  ledger: JobCostLedger
  db: () => OrchestrationDb | null
  jobTurns: (sessionId: string, since: number, limit: number) => Promise<JournalJobTurn[]>
  billing: (provider: JobCostProvider) => string | null
  /** Null when that computer can't say, now or ever. */
  remoteCost: (environmentId: string, dispatchId: string) => Promise<RemoteWorkerCost | null>
  itemsTouched: (chatId: string, from: number, to: number) => Promise<string[]>
  now: () => number
}

type PlacedTurns = { turns: JournalJobTurn[]; rows: LedgerTurn[] }

function countedProvider(provider: string): JobCostProvider | null {
  return provider === 'claude' || provider === 'codex' ? provider : null
}

export class JobCostRecorder {
  /** One pass places each chat once, so chats that write to each other never loop. */
  private placing = new Map<string, Promise<PlacedTurns>>()
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly deps: JobCostRecorderDeps) {}

  /** Brings a chat, the workers it started and the job it works for up to date. */
  record(sessionId: string): Promise<void> {
    const run = this.queue.then(async () => {
      this.placing = new Map()
      await this.recordChat(sessionId)
      await this.recordWorkersOf(sessionId)
      await this.refreshOwnDispatches(sessionId)
    })
    this.queue = run.catch(() => undefined)
    return run
  }

  /** Workers that ended without a word to the chat that started them. */
  refreshOpenDispatches(jobIds: ReadonlySet<string>): Promise<void> {
    const run = this.queue.then(async () => {
      this.placing = new Map()
      const db = this.deps.db()
      for (const { dispatchId, jobId } of this.deps.ledger.openDispatches()) {
        const row = jobIds.has(jobId) && db?.dispatches.getDispatchContextById(dispatchId)
        if (db && row && !isOpenDispatch(row)) {
          await this.recordDispatch(db, row)
        }
      }
    })
    this.queue = run.catch(() => undefined)
    return run
  }

  private readonly reads: JobOwnershipReads = {
    turnAt: async (sessionId, at) => {
      const rows: LedgerTurn[] = []
      for (const id of this.lineageOf(sessionId)) {
        rows.push(...(await this.place(id)).rows, ...this.deps.ledger.turnsOfSession(id))
      }
      return rows
        .filter((turn) => turn.startedAt <= at)
        .reduce<LedgerTurn | null>(
          (latest, turn) => (latest && latest.startedAt >= turn.startedAt ? latest : turn),
          null
        )
    },
    turn: async (sessionId, turnItemId) => this.deps.ledger.turn(sessionId, turnItemId),
    dispatch: (dispatchId) => {
      const db = this.deps.db()
      return db && dispatchFacts(db, dispatchId)
    },
    dispatchOf: (sender, at) => {
      const db = this.deps.db()
      return db && dispatchOfSender(db, sender, at)
    }
  }

  private lineageOf(sessionId: string): readonly string[] {
    return resolveLineageRunningSession(readAgentSessionRecordStore(), sessionId).lineage
  }

  private place(sessionId: string): Promise<PlacedTurns> {
    const known = this.placing.get(sessionId)
    if (known) {
      return known
    }
    // Answered as already stored while it is being placed, for a chat that leads back to itself.
    this.placing.set(
      sessionId,
      Promise.resolve({ turns: [], rows: this.deps.ledger.turnsOfSession(sessionId) })
    )
    const placed = this.placeTurns(sessionId)
    void placed.then(
      (result) => this.placing.set(sessionId, Promise.resolve(result)),
      () => undefined
    )
    return placed
  }

  private async placeTurns(sessionId: string): Promise<PlacedTurns> {
    const { ledger, now } = this.deps
    const record = readAgentSessionRecordStore()?.getRecord(sessionId)
    if (!record) {
      return { turns: [], rows: ledger.turnsOfSession(sessionId) }
    }
    const stored = ledger.turnsOfSession(sessionId)
    // A fork or taken-over chat carries turns another chat already counted.
    const begun = Math.max(record.createdAt, ledger.begunAt(now()))
    const since = Math.max(begun, stored.at(-RECOUNTED_TURNS)?.startedAt ?? 0)
    const turns = await this.deps.jobTurns(sessionId, since, MAX_TURNS)
    const rows: LedgerTurn[] = []
    let previous = stored.findLast((turn) => turn.startedAt < since) ?? null
    const provider = countedProvider(record.provider)
    const billing = provider && this.isOnThisComputer(record) ? this.deps.billing(provider) : null
    for (const turn of turns) {
      const known = ledger.turn(sessionId, turn.turnItemId)
      const owner = known ?? (await ownerOfTurn(sessionId, turn, previous, this.reads))
      const row: LedgerTurn = {
        sessionId,
        turnItemId: turn.turnItemId,
        jobId: owner.jobId,
        dispatchId: owner.dispatchId,
        userItemId: turn.userItemId,
        startedAt: turn.startedAt,
        endedAt: turn.endedAt,
        // The sign-in it ran under, never the one selected later.
        billing: known?.billing ?? billing,
        usd: known?.usd ?? null
      }
      ledger.putTurns([row])
      rows.push(row)
      previous = row
    }
    return { turns, rows }
  }

  private isOnThisComputer({ location }: AgentSessionConversationView): boolean {
    return location.executionHostId === 'local' && location.wslDistro === null
  }

  private async recordChat(sessionId: string): Promise<void> {
    const { ledger } = this.deps
    const record = readAgentSessionRecordStore()?.getRecord(sessionId)
    const { turns, rows } = await this.place(sessionId)
    if (!record || rows.length === 0) {
      return
    }
    const provider = countedProvider(record.provider)
    if (provider && this.isOnThisComputer(record)) {
      const { requests, complete } = await readAgentRequests(
        {
          provider,
          nativeIds: [...new Set(record.providerHandleChain.map(({ handle }) => handle.nativeId))],
          helperIds: [...new Set(turns.flatMap((turn) => turn.helperThreadIds))]
        },
        new Set(turns.map((turn) => turn.turnId))
      )
      const spend = usageByTurn(turns, requests)
      ledger.putTurns(
        rows.flatMap((row) => {
          const used = spend.get(row.turnItemId)
          return used ? [{ ...row, usd: complete && !used.unpriced ? used.usd : null }] : []
        })
      )
    }
    await this.noteItems(sessionId, rows)
  }

  private async noteItems(sessionId: string, rows: readonly LedgerTurn[]): Promise<void> {
    const chatId = this.rootOf(sessionId)
    for (const { turnItemId, startedAt, endedAt } of rows) {
      const uids = await this.deps.itemsTouched(chatId, startedAt, endedAt ?? this.deps.now())
      this.deps.ledger.putTurnItems(sessionId, turnItemId, uids)
    }
  }

  private rootOf(sessionId: string): string {
    return isOrcaSessionId(sessionId)
      ? createCanonicalOrcaSessionResolver(readAgentSessionRecordStore())(sessionId)
      : sessionId
  }

  private async recordWorkersOf(sessionId: string): Promise<void> {
    const db = this.deps.db()
    if (!db) {
      return
    }
    const begun = this.deps.ledger.begunAt(this.deps.now())
    const waiting = dispatchesCreatedByChat(db, this.rootOf(sessionId))
    const seen = new Set<string>()
    for (let row = waiting.pop(); row; row = waiting.pop()) {
      if (seen.has(row.id) || (dispatchTime(row.created_at) ?? 0) < begun) {
        continue
      }
      seen.add(row.id)
      const known = this.deps.ledger.dispatch(row.id)
      const settled = known?.endedAt != null && !isOpenDispatch(row) && !this.stillWorks(known)
      if (!settled || this.stillMissesRemoteCost(known)) {
        await this.recordDispatch(db, row)
      }
      waiting.push(...dispatchesCreatedByWorker(db, row.id))
    }
  }

  /** A turn cut short by a crash is closed later, in a chat nothing else reads again. */
  private stillWorks = ({ sessionId }: LedgerDispatch): boolean =>
    sessionId !== null &&
    this.deps.ledger.turnsOfSession(sessionId).some(({ endedAt }) => endedAt === null)

  private stillMissesRemoteCost = (known: LedgerDispatch | null): boolean =>
    known !== null && known.place !== null && known.remote === null

  /** A worker's own turn ended: its Dispatch may have settled with it. */
  private async refreshOwnDispatches(sessionId: string): Promise<void> {
    const db = this.deps.db()
    const id =
      db &&
      dispatchOfSender(db, { address: '', sessionId: this.rootOf(sessionId) }, this.deps.now())
    const row = id && db.dispatches.getDispatchContextById(id)
    if (row) {
      await this.recordDispatch(db, row, { chatRecorded: true })
    }
  }

  private async recordDispatch(
    db: OrchestrationDb,
    row: DispatchContextRow,
    { chatRecorded = false } = {}
  ): Promise<void> {
    const { ledger, now } = this.deps
    const jobId = ledger.dispatch(row.id)?.jobId ?? (await jobOfDispatch(row.id, this.reads))
    const open = isOpenDispatch(row)
    // One that never reached an agent used nothing.
    if (!jobId || (!open && row.assignee_handle === null && !row.assignee_orca_session_id)) {
      return
    }
    const startedAt = dispatchTime(row.dispatched_at ?? row.created_at) ?? now()
    const dispatch: LedgerDispatch = {
      dispatchId: row.id,
      jobId,
      workerId: firstDispatchOfWorker(db, row.id),
      parentId: row.creator_dispatch_id,
      sessionId: null,
      retry: row.retry_of_dispatch_id !== null,
      place: null,
      startedAt,
      endedAt: open ? null : Math.max(startedAt, dispatchTime(row.completed_at) ?? startedAt),
      billing: null,
      usd: null,
      remote: null
    }
    const environment = environmentOfDispatch(db, row.id)
    if (environment) {
      dispatch.place = environment.name
      dispatch.remote = open ? null : await this.deps.remoteCost(environment.id, row.id)
    } else if (row.assignee_orca_session_id) {
      const chat = this.lineageOf(row.assignee_orca_session_id)
      if (!chatRecorded) {
        for (const sessionId of chat) {
          await this.recordChat(sessionId)
        }
      }
      // Named only once its turns are in, since from then on they alone carry its cost.
      dispatch.sessionId = chat.some((id) => ledger.turnsOfSession(id).length > 0)
        ? (chat.at(-1) ?? null)
        : null
    } else if (!open) {
      Object.assign(dispatch, await this.terminalCost(db, dispatch))
    }
    ledger.putDispatch(dispatch)
  }

  /** A worker in a terminal has no chat: its agent's own file, from its start to its end. */
  private async terminalCost(
    db: OrchestrationDb,
    { dispatchId, startedAt, endedAt }: LedgerDispatch
  ): Promise<Pick<LedgerDispatch, 'billing' | 'usd'>> {
    const resource =
      db.workerTerminals.getWorkerTerminalResourceByOwner(dispatchId) ??
      db.workerTerminals.getWorkerTerminalResourceFormerlyOwnedBy(dispatchId)
    const session = readWorkerResumeSession(resource)
    const provider = session && countedProvider(session.agent)
    if (!session || !provider || session.captureHostId !== 'local') {
      return { billing: null, usd: null }
    }
    const conversation: AgentConversation = {
      provider,
      nativeIds: [session.providerSession.id],
      helperIds: []
    }
    const { requests, complete } = await readAgentRequests(conversation, new Set())
    const own = requests.filter(({ at }) => at >= startedAt && at <= (endedAt ?? at) + 999)
    const priced = complete && own.length > 0 && own.every(({ usd }) => usd !== null)
    return {
      billing: this.deps.billing(provider),
      usd: priced ? own.reduce((sum, { usd }) => sum + (usd ?? 0), 0) : null
    }
  }
}
