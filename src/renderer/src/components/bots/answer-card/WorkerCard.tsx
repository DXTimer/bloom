// The hover card of a worker under a bot: what it does now, and its last words or what it asks.
import { useCallback } from 'react'
import { useWorktreeActivityHost } from '@/components/sidebar/workspace-card/activity/use-worktree-activity-host'
import { useWorktreeAgentRows } from '@/components/sidebar/workspace-card/activity/useWorktreeAgentRows'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { useWorktreeAgentActivation } from '@/lib/agent-session/open/use-worktree-agent-activation'
import {
  resolveStructuredAgentSessionOwner,
  structuredAgentSessionOwnerForTab,
  structuredAgentSessionTargetForHost
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { getStructuredAgentSessionTabsByPaneKey } from '@/runtime/native-chat/tab-inventory/structured-agent-session-tabs'
import { workspaceOwnerKeys } from '@/lib/workspace/ownership/worktree-runtime-owner-state'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import type { BotWorkspaceTask } from '#shared/bots/chat-tree/bot-chat-tree'
import type { ExecutionHostId } from '#shared/execution-host/execution-host'
import { ChatCardBody, TerminalCardBody } from './AgentCardBody'
import { leadWorkerAgent, workerCardState } from './worker-card-state'
import { WorkerCardStateLine } from './WorkerCardStateLine'
import { lastStatusMessage } from './worker-last-message'

const OWNER_FIELDS = [...workspaceOwnerKeys, 'unifiedTabsByWorktree'] as const

export type WorkerCardProps = {
  worktreeId: string
  executionHostId: ExecutionHostId
  runtimeOwnerEnvironmentId?: string
  title: string
  task: BotWorkspaceTask | undefined
  done: boolean
  doneAt: number | undefined
  onOpenWorkspace: () => void
  onClose: () => void
}

export function WorkerCard({
  worktreeId,
  executionHostId,
  runtimeOwnerEnvironmentId,
  title,
  task,
  done,
  doneAt,
  onOpenWorkspace,
  onClose
}: WorkerCardProps): React.JSX.Element {
  const { activityHostId } = useWorktreeActivityHost(
    worktreeId,
    executionHostId,
    runtimeOwnerEnvironmentId
  )
  const lead = leadWorkerAgent(useWorktreeAgentRows(worktreeId, true, activityHostId))
  const activate = useWorktreeAgentActivation(worktreeId, executionHostId)
  // Finished, its tab may be closed; its chat is still there to read.
  const closedChat = lead ? null : (task?.sessionId ?? null)
  const sessionId = lead ? chatPaneKeySessionId(lead.paneKey) : closedChat
  const owner = useAppStoreFields(OWNER_FIELDS, (state) => {
    const tab =
      lead && getStructuredAgentSessionTabsByPaneKey(state.unifiedTabsByWorktree).get(lead.paneKey)
    return tab
      ? structuredAgentSessionOwnerForTab(state, tab)
      : resolveStructuredAgentSessionOwner(state, worktreeId)
  })
  const target = structuredAgentSessionTargetForHost(owner)
  const open = useCallback((): void => {
    onClose()
    if (lead) {
      activate(lead.tab.id, lead.paneKey)
    } else if (closedChat && target) {
      void activateAiVaultStructuredSession(
        { structuredSession: { workspaceId: worktreeId, sessionId: closedChat } },
        undefined,
        target
      )
    } else {
      onOpenWorkspace()
    }
  }, [activate, closedChat, lead, onClose, onOpenWorkspace, target, worktreeId])
  const state = workerCardState(lead, task, { done, doneAt })
  return (
    <div data-worker-card={worktreeId} className="space-y-2">
      <div className="text-[13px] leading-snug font-semibold text-foreground [overflow-wrap:anywhere]">
        {title}
      </div>
      {sessionId && target ? (
        <ChatCardBody
          key={sessionId}
          target={target}
          sessionId={sessionId}
          fallback={lead ? lastStatusMessage(lead.entry) : ''}
          onOpenChat={open}
        >
          {(now) =>
            now === 'answered' ? null : (
              <WorkerCardStateLine state={now === 'asks' ? { kind: 'needs-you' } : state} />
            )
          }
        </ChatCardBody>
      ) : (
        <>
          <WorkerCardStateLine state={state} />
          {lead ? (
            <TerminalCardBody entry={lead.entry} asks={state.kind === 'needs-you'} onOpen={open} />
          ) : null}
        </>
      )}
    </div>
  )
}
