import type { AgentJournalRenderItem } from '#shared/agent-session/journal/agent-session-journal-types'
import {
  readAgentMessageSource,
  type AgentMessageSource
} from '#shared/agent-session/journal/agent-session-message-source'
import { readAgentJournalTurn } from '#shared/agent-session/lifecycle/records/agent-session-turn-record'
import { journalCanonicalItemId, journalVisibleItem } from '../history/journal-sql-item-reads'
import type { JournalSqlScope } from './journal-sql-scope'
import type { JobTurn, JobTurnOpener } from '../../../job-costs/job-turn-ownership'

/** A turn as the job costs count it: when, who opened it and its helpers, never its words. */
export type JournalJobTurn = JobTurn & { turnId: string; helperThreadIds: string[] }

function openerFromAgents(from: AgentMessageSource, at: number): JobTurnOpener {
  const message = from.orchestration
  if (message?.message === 'task') {
    return { kind: 'task', dispatchId: message.dispatchId }
  }
  return {
    kind: 'mail',
    at,
    dispatchId: message?.message === 'mail-notice' ? message.dispatchId : null,
    messageIds:
      message?.message === 'mail-notice' ? message.messages.map(({ messageId }) => messageId) : [],
    senders: from.senders.map(({ party }) => ({
      address: party.address,
      sessionId: party.orcaSessionId
    }))
  }
}

function openerOf(
  item: AgentJournalRenderItem | null,
  originTurnItemId: string | undefined,
  at: number
): JobTurnOpener {
  const body = item?.body.kind === 'message' && item.body.role === 'user' ? item.body : null
  if (originTurnItemId || !body || body.origin === 'restart-continuation') {
    return { kind: 'continues', turnItemId: originTurnItemId ?? null }
  }
  const from = readAgentMessageSource(body.from)
  return from ? openerFromAgents(from, at) : { kind: 'person' }
}

/** The chat's newest root turns from `since` on, oldest first. */
export function readJournalDomainJobTurns(
  scope: JournalSqlScope,
  { since, limit }: { since: number; limit: number }
): JournalJobTurn[] {
  const canonical = journalCanonicalItemId(scope.db, scope.prefix)
  const rows = scope.db
    .prepare(`SELECT payload_json FROM journal_items INDEXED BY journal_items_kind
    WHERE session_id=? AND epoch=? AND hidden=0 AND kind='turn' AND root=1 AND queue_command_turn=0
    ORDER BY ordinal DESC LIMIT ?`)
    .all(...scope.prefix, limit)
  const turns: JournalJobTurn[] = []
  for (const row of rows) {
    const item = scope.decode<AgentJournalRenderItem>(scope.examined(row).payload_json)
    const turn = readAgentJournalTurn(item.body)
    const startedAt = turn?.requestedAt ?? turn?.startedAt
    if (!turn || startedAt === undefined || startedAt < since) {
      continue
    }
    const userItemId = turn.userItemId ? canonical(turn.userItemId) : null
    const opener = userItemId ? journalVisibleItem(scope.db, scope.prefix, userItemId) : null
    turns.push({
      turnItemId: item.itemId,
      turnId: turn.turnId,
      userItemId,
      opener: openerOf(opener, turn.originTurnItemId, startedAt),
      startedAt,
      endedAt: turn.state === 'running' ? null : (turn.completedAt ?? startedAt),
      helperThreadIds: (turn.codexSpawnedHelpers ?? []).map(({ id }) => id)
    })
  }
  return turns.toReversed()
}
