import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { DispatchContextRow } from '../runtime/orchestration/db/orchestration-records'
import { readMessageSenderDispatch } from '../runtime/orchestration/db/messages/message-sender-dispatch'
import {
  ABANDONED_HERE,
  getRemoteDispatch,
  isRemoteAttemptSettledForRetry,
  isRemoteDispatchTerminal,
  type RemoteDispatchRow
} from '../runtime/orchestration/db/remote-owned/remote-dispatch-records'
import { DISPATCH_CONTEXT_COLUMN_LIST } from '../runtime/orchestration/db/row-column-lists'
import { exposeUtcTimestamp, toSqliteUtcTimestamp } from '../runtime/orchestration/db/utc-timestamp'
import type { JobDispatchFacts, JobTurnSender } from './job-turn-ownership'

/** The database keeps whole seconds; a turn that began within that second still covers the row. */
const SECOND_MS = 999
const MAX_CREATED = 500

export function dispatchTime(value: string | null): number | null {
  const at = value === null ? Number.NaN : Date.parse(exposeUtcTimestamp(value) ?? '')
  return Number.isFinite(at) ? at : null
}

/** A Dispatch as the job costs read it, whether this computer runs it or a paired server does. */
export type JobDispatch = {
  id: string
  open: boolean
  createdAt: number
  startedAt: number
  endedAt: number | null
  retryOf: string | null
  /** The Dispatch of the same worker before this one. */
  earlier: string | null
  creatorSessionId: string | null
  creatorDispatchId: string | null
  assigneeSessionId: string | null
  /** Whether it ever got to an agent. */
  assigned: boolean
  environment: { id: string; name: string } | null
}

function localDispatch(db: OrchestrationDb, row: DispatchContextRow): JobDispatch {
  const createdAt = dispatchTime(row.created_at) ?? 0
  const startedAt = dispatchTime(row.dispatched_at) ?? createdAt
  return {
    id: row.id,
    open: row.status === 'pending' || row.status === 'dispatched',
    createdAt,
    startedAt,
    endedAt: Math.max(startedAt, dispatchTime(row.completed_at) ?? startedAt),
    retryOf: row.retry_of_dispatch_id,
    earlier: row.retry_of_dispatch_id ?? row.follow_up_of_dispatch_id ?? null,
    creatorSessionId: row.creator_orca_session_id,
    creatorDispatchId: row.creator_dispatch_id,
    assigneeSessionId: row.assignee_orca_session_id,
    assigned: row.assignee_handle !== null || Boolean(row.assignee_orca_session_id),
    environment: environmentOfDispatch(db, row.id)
  }
}

type ServerRow = RemoteDispatchRow & {
  link_state: string | null
  server_name: string | null
  earlier_id: string | null
}

const SERVER_ROWS = `SELECT r.*, l.state AS link_state, l.server_name,
    (SELECT p.dispatch_id FROM remote_dispatches p
      WHERE p.task_id = r.task_id AND p.rowid < r.rowid ORDER BY p.rowid DESC LIMIT 1) AS earlier_id
  FROM remote_dispatches r LEFT JOIN remote_run_links l ON l.conversation_id = r.conversation_id`

/** One a paired server runs as its own; its times here are when this computer heard of them. */
function serverDispatch(db: OrchestrationDb, row: ServerRow): JobDispatch {
  const startedAt = dispatchTime(row.created_at) ?? 0
  const earlier = row.earlier_id ? getRemoteDispatch(db, row.earlier_id) : undefined
  return {
    id: row.dispatch_id,
    open:
      !isRemoteDispatchTerminal(row) &&
      row.task_settled_here !== ABANDONED_HERE &&
      row.link_state !== 'closed',
    createdAt: startedAt,
    startedAt,
    endedAt: Math.max(startedAt, dispatchTime(row.updated_at) ?? startedAt),
    retryOf: earlier && isRemoteAttemptSettledForRetry(earlier) ? earlier.dispatch_id : null,
    earlier: earlier?.dispatch_id ?? null,
    creatorSessionId: row.creator_orca_session_id,
    creatorDispatchId: null,
    assigneeSessionId: null,
    assigned: true,
    environment: { id: row.environment_id, name: row.server_name ?? row.environment_id }
  }
}

function serverRowsWhere(db: OrchestrationDb, where: string, value: string): JobDispatch[] {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the record's own columns plus the three named here.
  const rows = db.db
    .prepare(`${SERVER_ROWS} WHERE ${where} ORDER BY r.rowid DESC LIMIT ${MAX_CREATED}`)
    .all(value) as ServerRow[]
  return rows.map((row) => serverDispatch(db, row))
}

export function jobDispatch(db: OrchestrationDb, dispatchId: string): JobDispatch | null {
  const row = db.dispatches.getDispatchContextById(dispatchId)
  return row
    ? localDispatch(db, row)
    : (serverRowsWhere(db, 'r.dispatch_id = ?', dispatchId)[0] ?? null)
}

export function dispatchFacts(db: OrchestrationDb, dispatchId: string): JobDispatchFacts | null {
  const dispatch = jobDispatch(db, dispatchId)
  return dispatch
    ? {
        dispatchId,
        retryOf: dispatch.retryOf,
        creatorSessionId: dispatch.creatorSessionId,
        creatorDispatchId: dispatch.creatorDispatchId,
        createdAt: dispatch.createdAt + SECOND_MS
      }
    : null
}

/** The Dispatch whose worker sent this message, noted as it came in. */
export function dispatchOfMessage(db: OrchestrationDb, messageId: string): string | null {
  return readMessageSenderDispatch(db, messageId)?.dispatchId ?? null
}

/** The Dispatch a chat or terminal was working on when it wrote. */
export function dispatchOfSender(
  db: OrchestrationDb,
  { address, sessionId }: JobTurnSender,
  at: number
): string | null {
  const [column, value] =
    sessionId === null ? ['assignee_handle', address] : ['assignee_orca_session_id', sessionId]
  const row = db.db
    .prepare(`SELECT id FROM dispatch_contexts WHERE ${column} = ? AND created_at <= ?
      ORDER BY rowid DESC LIMIT 1`)
    .get(value, toSqliteUtcTimestamp(at))
  return typeof row?.id === 'string' ? row.id : null
}

function localRowsWhere(db: OrchestrationDb, where: string, value: string): JobDispatch[] {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the column list names every column of the row type.
  const rows = db.db
    .prepare(`SELECT ${DISPATCH_CONTEXT_COLUMN_LIST} FROM dispatch_contexts WHERE ${where}
      ORDER BY rowid DESC LIMIT ${MAX_CREATED}`)
    .all(value) as DispatchContextRow[]
  return rows.map((row) => localDispatch(db, row))
}

/** A server also tells of the helpers its workers start; it counts those with the worker, so only
 *  Tasks placed from here are listed. */
export const dispatchesCreatedByChat = (db: OrchestrationDb, rootSessionId: string) => [
  ...localRowsWhere(db, 'creator_orca_session_id = ?', rootSessionId),
  ...serverRowsWhere(
    db,
    `r.creator_orca_session_id = ?
      AND EXISTS (SELECT 1 FROM remote_placements p WHERE p.task_id = r.task_id)`,
    rootSessionId
  )
]

export const dispatchesCreatedByWorker = (db: OrchestrationDb, dispatchId: string) =>
  localRowsWhere(db, 'creator_dispatch_id = ?', dispatchId)

/** The first Dispatch of the same worker, through second tries and follow-ups. */
export function firstDispatchOfWorker(db: OrchestrationDb, dispatchId: string): string {
  const seen = new Set<string>()
  let id = dispatchId
  while (!seen.has(id)) {
    seen.add(id)
    id = jobDispatch(db, id)?.earlier ?? id
  }
  return id
}

function environmentOfDispatch(
  db: OrchestrationDb,
  dispatchId: string
): { id: string; name: string } | null {
  const row = db.db
    .prepare(
      'SELECT environment_id, environment_name FROM federated_dispatches WHERE dispatch_id = ?'
    )
    .get(dispatchId)
  return row ? { id: String(row.environment_id), name: String(row.environment_name) } : null
}

export const agentOnServer = (db: OrchestrationDb, dispatchId: string): string | null =>
  getRemoteDispatch(db, dispatchId)?.agent ?? null

export function taskTitleOfDispatch(db: OrchestrationDb, dispatchId: string): string | null {
  const row = db.db
    .prepare(`SELECT COALESCE(t.display_name, t.task_title) AS title FROM tasks t
      WHERE t.id = COALESCE((SELECT task_id FROM dispatch_contexts WHERE id = ?1),
        (SELECT task_id FROM remote_dispatches WHERE dispatch_id = ?1))`)
    .get(dispatchId)
  return typeof row?.title === 'string' && row.title.trim() !== '' ? row.title : null
}
