import type { NativeChatArtifact } from '../../../../shared/native-chat/artifacts/native-chat-artifact'
import type { AgentJournalCursor } from '../../../../shared/agent-session/journal/agent-session-journal-identity'
import type { JournalSqlReaderPool } from '../journal-sql-reader-pool'

/** `known`: the cursor the caller's list was read at; the same one answers without a list. */
export type JournalArtifactsRead = {
  kind: 'artifacts'
  limit: number
  known?: AgentJournalCursor
}
export type JournalArtifactsResult = {
  kind: 'artifacts'
  cursor: AgentJournalCursor
  /** Newest first; null when `known` still stands. */
  artifacts: NativeChatArtifact[] | null
}

/** One chat's pages and images, read on a reader worker without opening the chat. */
export async function readJournalArtifacts(
  readers: Pick<JournalSqlReaderPool, 'point'>,
  sessionId: string,
  read: Omit<JournalArtifactsRead, 'kind'>
): Promise<JournalArtifactsResult> {
  const result = await readers.point({ sessionId, operation: { kind: 'artifacts', ...read } })
  if (result.kind !== 'artifacts') {
    throw new Error(`journal reader answered ${result.kind} for artifacts`)
  }
  return result
}
