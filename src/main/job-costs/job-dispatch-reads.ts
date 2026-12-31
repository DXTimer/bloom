import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { DispatchContextRow } from '../runtime/orchestration/db/orchestration-records'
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

export const isOpenDispatch = ({ status }: Pick<DispatchContextRow, 'status'>) =>
  status === 'pending' || status === 'dispatched'

export function dispatchFacts(db: OrchestrationDb, dispatchId: string): JobDispatchFacts | null {
  const row = db.dispatches.getDispatchContextById(dispatchId)
  return row
    ? {
        dispatchId,
        retryOf: row.retry_of_dispatch_id,
        creatorSessionId: row.creator_orca_session_id,
        creatorDispatchId: row.creator_dispatch_id,
        createdAt: (dispatchTime(row.created_at) ?? 0) + SECOND_MS
      }
    : null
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

function rowsWhere(db: OrchestrationDb, where: string, value: string): DispatchContextRow[] {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the column list names every column of the row type.
  return db.db
    .prepare(`SELECT ${DISPATCH_CONTEXT_COLUMN_LIST} FROM dispatch_contexts WHERE ${where}
      ORDER BY rowid DESC LIMIT ${MAX_CREATED}`)
    .all(value) as DispatchContextRow[]
}

export const dispatchesCreatedByChat = (db: OrchestrationDb, rootSessionId: string) =>
  rowsWhere(db, 'creator_orca_session_id = ?', rootSessionId)

export const dispatchesCreatedByWorker = (db: OrchestrationDb, dispatchId: string) =>
  rowsWhere(db, 'creator_dispatch_id = ?', dispatchId)

/** The first Dispatch of the same worker, through second tries and follow-ups. */
export function firstDispatchOfWorker(db: OrchestrationDb, dispatchId: string): string {
  const seen = new Set<string>()
  let id = dispatchId
  while (!seen.has(id)) {
    seen.add(id)
    const row = db.dispatches.getDispatchContextById(id)
    id = row?.retry_of_dispatch_id ?? row?.follow_up_of_dispatch_id ?? id
  }
  return id
}

export function environmentOfDispatch(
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

export function taskTitleOfDispatch(db: OrchestrationDb, dispatchId: string): string | null {
  const row = db.db
    .prepare(`SELECT COALESCE(t.display_name, t.task_title) AS title FROM dispatch_contexts d
      JOIN tasks t ON t.id = d.task_id WHERE d.id = ?`)
    .get(dispatchId)
  return typeof row?.title === 'string' && row.title.trim() !== '' ? row.title : null
}
