// The approval or question a chat waits on, read and answered outside its tab.
import { useCallback, useEffect, useRef } from 'react'
import {
  pendingStructuredSessionPrompts,
  type StructuredPromptItem
} from '#shared/agent-session/view/structured-agent-session-message-projection'
import type { AgentSessionPromptResponse } from '#shared/agent-session/requests/prompts/agent-session-question-answer'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { useStructuredAgentSessionRead } from '../session/structured/read/use-structured-agent-session-read'
import { useStructuredAgentSessionMutate } from '../session/structured/writes/use-structured-agent-session-mutate'
import { respondToStructuredAgentSessionPrompt } from './structured-agent-session-prompt-response'

export type ChatPrompt = {
  prompt: StructuredPromptItem | null
  /** Null when the host did not take it, such as a question answered meanwhile. */
  respond: (item: StructuredPromptItem, response: AgentSessionPromptResponse) => Promise<unknown>
}

/** Reads the chat as its tab would, without holding its agent or marking it seen: the owner has only
 *  glanced at it. */
export function useChatPrompt(
  target: RuntimeClientTarget,
  sessionId: string,
  { showsReplyText = false }: { showsReplyText?: boolean } = {}
): ChatPrompt & { state: ReturnType<typeof useStructuredAgentSessionRead>['state'] } {
  const { state } = useStructuredAgentSessionRead({
    sessionId,
    target,
    isVisible: true,
    isViewed: false,
    showsReplyText
  })
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])
  const { admit } = useStructuredAgentSessionMutate({ sessionId, target, stateRef })
  const respond = useCallback<ChatPrompt['respond']>(
    (item, response) => respondToStructuredAgentSessionPrompt({ item, response, action: admit() }),
    [admit]
  )
  const [prompt] = pendingStructuredSessionPrompts({
    journalItems: state.items,
    currentRequests: state.currentRequests,
    actionablePromptIds: state.actionablePromptIds
  })
  return { prompt: prompt ?? null, respond, state }
}
