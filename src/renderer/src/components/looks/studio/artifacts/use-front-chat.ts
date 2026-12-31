import { useMemo, useState } from 'react'
import { isStructuredTab } from '#shared/agent-session/view/structured-agent-session-tab'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import type { Tab } from '#shared/workspace-layout/tab-groups/tab-types'
import { selectFocusedTab } from '@/lib/focused-chat-workers'
import {
  structuredAgentSessionOwnerForTab,
  structuredAgentSessionTargetForHost
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { useAppStore } from '@/store'
import { useShallow } from '@/store/shallow'

export type FrontChat = {
  tabId: string
  sessionId: string
  workspaceId: string
  target: RuntimeClientTarget
}

/** The chat in front, or the last one that was while another kind of tab covers it. */
export function useFrontChat(): FrontChat | null {
  const [last, setLast] = useState<Pick<Tab, 'id' | 'worktreeId'> | null>(null)
  const { tab, owner } = useAppStore(
    useShallow((state) => {
      const workspaceId = state.activeView === 'terminal' ? state.activeWorktreeId : null
      const front = selectFocusedTab(state, workspaceId)
      const chat =
        front && isStructuredTab(front)
          ? front
          : (last?.worktreeId === workspaceId &&
              workspaceId &&
              state.unifiedTabsByWorktree[workspaceId]?.find(({ id }) => id === last?.id)) ||
            null
      return { tab: chat, owner: chat ? structuredAgentSessionOwnerForTab(state, chat) : null }
    })
  )
  if (tab && tab.id !== last?.id) {
    setLast({ id: tab.id, worktreeId: tab.worktreeId })
  }
  const tabId = tab?.id
  const sessionId = tab?.entityId
  const workspaceId = tab?.worktreeId
  return useMemo(() => {
    const target = structuredAgentSessionTargetForHost(owner)
    return tabId && sessionId && workspaceId && target
      ? { tabId, sessionId, workspaceId, target }
      : null
  }, [owner, sessionId, tabId, workspaceId])
}
