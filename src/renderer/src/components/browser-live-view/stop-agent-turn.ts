import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { structuredAgentSessionPayloadFingerprint } from '#shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { structuredSessionOperationId } from '@/components/native-chat/session/structured/writes/structured-agent-session-operation-id'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'

/** The Stop of a worker's own chat, for one that is not open here; false when the host refused it. */
export async function stopAgentTurn(
  target: RuntimeClientTarget,
  sessionId: string
): Promise<boolean> {
  const history = await callStructuredAgentSession(target, 'agentSession.history', {
    sessionId,
    direction: 'tail',
    limit: 1
  })
  const fence = history.ok ? history.page.fence : history.fence
  const result = await callStructuredAgentSession(target, 'agentSession.cancel', {
    envelope: {
      sessionId,
      clientOperationId: structuredSessionOperationId(),
      expectedRuntimeFence: fence ?? null,
      payloadFingerprint: structuredAgentSessionPayloadFingerprint({
        method: 'agentSession.cancel',
        sessionId,
        fields: {}
      })
    }
  })
  return result.ok
}
