import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import type { NativeChatArtifact } from '../../native-chat/artifacts/native-chat-artifact'
import { SessionId } from './structured-agent-session-identifiers'

export const SessionArtifactsParams = lazyZodSchema(() =>
  z
    .object({
      sessionId: SessionId,
      /** The revision the caller holds; when it still stands, the answer has no list. */
      known: z.string().max(64).optional()
    })
    .strict()
)

/** Pages and images the agent showed, newest first: of every chat of the bot whose chat this is,
 *  else of this chat alone. */
export type AgentSessionArtifactsResult = { revision: string } & (
  | { unchanged: true }
  | { scope: 'bot' | 'chat'; artifacts: NativeChatArtifact[] }
)
