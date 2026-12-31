import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { projectStructuredItemToNativeChat } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import {
  nativeChatArtifactKey,
  type NativeChatArtifact
} from '../../../../shared/native-chat/artifacts/native-chat-artifact'
import { nativeChatArtifactSources } from '../../../../shared/native-chat/artifacts/native-chat-artifact-sources'
import type { JournalSqlScope } from '../chat-reads/journal-sql-scope'
import { JOURNAL_FIND_SEARCHABLE } from '../find/journal-domain-find'
import { hasJournalTextTailTable, hydrateJournalTextTail } from '../text-tail/journal-text-tail'
import type { JournalArtifactsRead, JournalArtifactsResult } from './journal-artifact-reads'

// A visual's line, a Markdown or HTML image, a link to an image file, or a generated image.
const MARKS = [
  '::orca-visual{',
  '![',
  '<img',
  '"image-ref"',
  '.png',
  '.jp',
  '.gif',
  '.webp',
  '.svg'
]
const SHOWS_SOMETHING = MARKS.map((mark) => `instr(payload_json,'${mark}')>0`).join(' OR ')
// Text saved as a tail is not in the payload; those rows are looked at whole.
const HAS_TAIL = `EXISTS(SELECT 1 FROM journal_text_tail AS tail WHERE tail.session_id=item.session_id
  AND tail.epoch=item.epoch AND tail.item_id=item.item_id)`

/** What the agent's settled messages since the latest /clear show; SQLite passes over all others. */
export function readJournalDomainArtifacts(
  { db, prefix, epoch, sessionId }: JournalSqlScope,
  { known, limit }: JournalArtifactsRead
): JournalArtifactsResult {
  const head = db
    .prepare('SELECT last_sequence FROM journal_chat_state WHERE session_id=? AND epoch=?')
    .get(...prefix)
  const cursor = { epoch, sequence: Number(head?.last_sequence ?? 0) }
  if (known?.epoch === cursor.epoch && known.sequence === cursor.sequence) {
    return { kind: 'artifacts', cursor, artifacts: null }
  }
  const clear = db
    .prepare(
      `SELECT sequence FROM journal_items INDEXED BY journal_items_context_clear
       WHERE session_id=? AND epoch=? AND hidden=0 AND context_clear=1 ORDER BY sequence DESC LIMIT 1`
    )
    .get(...prefix)
  const rows = db
    .prepare(
      `SELECT payload_json FROM journal_items AS item INDEXED BY journal_items_root_position
       WHERE session_id=? AND epoch=? AND sequence>=? AND ${JOURNAL_FIND_SEARCHABLE}
         AND message_role='assistant'
         AND (${SHOWS_SOMETHING}${hasJournalTextTailTable(db) ? ` OR ${HAS_TAIL}` : ''})
       ORDER BY sequence DESC, sequence_index DESC, ordinal DESC`
    )
    .iterate(...prefix, Number(clear?.sequence ?? 0))
  const artifacts = new Map<string, NativeChatArtifact>()
  for (const row of rows) {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the column holds the stored render item.
    const stored = JSON.parse(String(row.payload_json)) as AgentJournalRenderItem
    const item = hydrateJournalTextTail(db, prefix, stored)
    const message = projectStructuredItemToNativeChat(item)
    // Rows come newest first, so the last one a message shows goes in first.
    for (const source of message ? nativeChatArtifactSources(message.blocks).toReversed() : []) {
      const artifact = {
        ...source,
        sessionId,
        itemId: item.itemId,
        at: message?.timestamp ?? item.observedAt
      }
      const key = nativeChatArtifactKey(artifact)
      if (!artifacts.has(key)) {
        artifacts.set(key, artifact)
      }
    }
    if (artifacts.size >= limit) {
      break
    }
  }
  return { kind: 'artifacts', cursor, artifacts: [...artifacts.values()].slice(0, limit) }
}
