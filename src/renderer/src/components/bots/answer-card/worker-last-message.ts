import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import type { AgentJournalRenderItem } from '#shared/agent-session/journal/agent-session-journal-types'
import { latestStructuredAgentSessionAssistantMessage } from '#shared/agent-session/requests/structured-agent-session-latest-request'
import { markdownPlainText } from '#shared/markdown/markdown-plain-text'

/** More than five lines of the card hold. */
const MOST = 1200

function isUserMessage({ body }: AgentJournalRenderItem): boolean {
  return body.kind === 'message' && body.role === 'user'
}

export const plainMessage = (message: string): string =>
  markdownPlainText(message.slice(0, MOST)).trim()

/** The newest thing the agent itself said, of an earlier turn while this one has no words yet. */
export function lastChatMessage(items: readonly AgentJournalRenderItem[]): string {
  let rest = items
  while (rest.length > 0) {
    const said = plainMessage(latestStructuredAgentSessionAssistantMessage(rest))
    if (said) {
      return said
    }
    const turn = rest.findLastIndex(isUserMessage)
    rest = turn > 0 ? rest.slice(0, turn) : []
  }
  return ''
}

/** What a status row kept of it: short, and never a tool's output. */
export function lastStatusMessage(
  entry: Pick<
    AgentStatusEntry,
    'lastAssistantMessage' | 'lastAssistantMessageIsToolOutput' | 'lastCompletedAssistantMessage'
  >
): string {
  return plainMessage(rawStatusMessage(entry))
}

/** The same as it was written, for a reader that compares it often. */
export function rawStatusMessage(
  entry: Pick<
    AgentStatusEntry,
    'lastAssistantMessage' | 'lastAssistantMessageIsToolOutput' | 'lastCompletedAssistantMessage'
  >
): string {
  const said = entry.lastAssistantMessageIsToolOutput ? '' : entry.lastAssistantMessage
  return said?.trim() || entry.lastCompletedAssistantMessage || ''
}
