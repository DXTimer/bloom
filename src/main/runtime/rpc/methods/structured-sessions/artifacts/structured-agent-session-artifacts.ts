// `agentSession.artifacts`: read from the saved journals, so a chat nobody opened is never loaded.
import { createHash } from 'node:crypto'
import type { Bot } from '../../../../../../shared/bot-types'
import { isOrcaSessionId } from '../../../../../../shared/agent-session/identity/orca-session-address'
import { botOfHomeWorkspace } from '../../../../../../shared/bots/workspaces/bot-homes'
import {
  SessionArtifactsParams,
  type AgentSessionArtifactsResult
} from '../../../../../../shared/rpc-contract/structured-agent-session/agent-session-artifacts-params'
import { folderWorkspaceKey } from '../../../../../../shared/workspace/identity/workspace-scope'
import {
  isBotBackgroundRun,
  type BotBackgroundRuns
} from '../../../../../bots/automations/bot-background-run-records'
import {
  readJournalArtifacts,
  type JournalArtifactsResult
} from '../../../../../native-chat/agent-session-journal/artifacts/journal-artifact-reads'
import type { JournalSqlDatabase } from '../../../../../native-chat/agent-session-journal/database/journal-sql-database'
import type { JournalSqlReaderPool } from '../../../../../native-chat/agent-session-journal/journal-sql-reader-pool'
import {
  clearedInto,
  conversationRecordReader,
  type AgentSessionRecordReader
} from '../../../../orchestration/addressing/session-lineage/structured-session-lineage'
import { defineMethod } from '../../../core'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'

const ARTIFACTS_LIMIT = 500
const KEPT_CHATS = 512

type Journal = Pick<JournalSqlDatabase, 'sessionEpoch'> & {
  readers: Pick<JournalSqlReaderPool, 'point'>
}
type ChatArtifacts = Pick<JournalArtifactsResult, 'cursor'> & {
  artifacts: NonNullable<JournalArtifactsResult['artifacts']>
}

// Per journal, so another profile's chats are never answered from here.
const kept = new WeakMap<object, Map<string, ChatArtifacts>>()

/** One chat's list, read again only once its journal moved. */
async function chatArtifacts(journal: Journal, sessionId: string): Promise<ChatArtifacts | null> {
  if ((await journal.sessionEpoch(sessionId)) === null) {
    return null
  }
  const chats = kept.get(journal) ?? new Map<string, ChatArtifacts>()
  kept.set(journal, chats)
  const last = chats.get(sessionId)
  const { cursor, artifacts } = await readJournalArtifacts(journal.readers, sessionId, {
    limit: ARTIFACTS_LIMIT,
    known: last?.cursor
  })
  const now = { cursor, artifacts: artifacts ?? last?.artifacts ?? [] }
  chats.delete(sessionId)
  chats.set(sessionId, now)
  if (chats.size > KEPT_CHATS) {
    chats.delete(chats.keys().next().value!)
  }
  return now
}

/** The bot's own chats as its list has them: no background runs, nothing from before a /clear. */
function botChats(
  store: AgentSessionRecordReader,
  bot: Pick<Bot, 'folderWorkspaceId'>,
  backgroundRuns: BotBackgroundRuns
): string[] {
  const home = folderWorkspaceKey(bot.folderWorkspaceId)
  return (store.listRecordsInWorkspace?.(home) ?? store.listRecords()).flatMap((record) =>
    isOrcaSessionId(record.sessionId) &&
    record.location.workspaceId === home &&
    clearedInto(record) === null &&
    !isBotBackgroundRun(backgroundRuns, record)
      ? [record.sessionId]
      : []
  )
}

export const STRUCTURED_AGENT_SESSION_ARTIFACT_METHODS = [
  defineMethod({
    name: 'agentSession.artifacts',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: SessionArtifactsParams,
    handler: async ({ sessionId, known }, ctx): Promise<AgentSessionArtifactsResult> => {
      const { deps } = await requireInstalledStructuredHost(ctx, sessionId)
      const store = conversationRecordReader(deps.store)
      const workspaceId = deps.store.getConversation(sessionId)?.location.workspaceId
      const { records: bots, lookAround } = ctx.runtime.parts.bots
      const bot = bots.enabled() ? botOfHomeWorkspace(bots.list(), workspaceId) : null
      const sessions = bot
        ? [...new Set([sessionId, ...botChats(store, bot, lookAround)])]
        : [sessionId]
      const chats: ChatArtifacts[] = []
      // One chat at a time, so a bot with many chats never fills the readers that serve chat history.
      for (const session of sessions) {
        const chat = await chatArtifacts(deps.journalDatabase, session)
        if (chat) {
          chats.push(chat)
        }
      }
      const artifacts = chats
        .flatMap((chat) => chat.artifacts)
        .sort((a, b) => b.at - a.at)
        .slice(0, ARTIFACTS_LIMIT)
      const scope = bot ? 'bot' : 'chat'
      const revision = createHash('sha256')
        .update(JSON.stringify([scope, artifacts]))
        .digest('hex')
        .slice(0, 32)
      return revision === known ? { revision, unchanged: true } : { revision, scope, artifacts }
    }
  })
]
