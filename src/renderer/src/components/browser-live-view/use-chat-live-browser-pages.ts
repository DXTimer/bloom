import { useMemo } from 'react'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import type { BrowserPage } from '#shared/browser/workspaces/browser-workspace-types'
import { workspaceOwnerKeys } from '@/lib/workspace/ownership/worktree-runtime-owner-state'
import {
  useLiveBrowserPages,
  type LiveBrowserPage
} from '@/lib/browser/live-view/live-browser-pages'
import { selectVisibleAgentOrchestration } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import {
  SEAM_SCOPED_TAB_RECORD_FIELDS,
  SEAM_TAB_MAP_FIELDS
} from '@/store/workspace-layout/seam-record-fields'
import { useShallow } from '@/store/shallow'
import { findPage } from '@/store/slices/browser/pages/browser-page-records'
import { useAppStoreFieldsWhen } from '@/store/use-app-store-keys'

export type ChatLiveBrowserPage = LiveBrowserPage & {
  page: BrowserPage
  /** The worker that uses the page; null for the chat's own agent. */
  workerName: string | null
}

const NONE: readonly string[] = []
const MAX_WORKER_DEPTH = 6

const workerKeys = [
  ...workspaceOwnerKeys,
  ...SEAM_TAB_MAP_FIELDS,
  SEAM_SCOPED_TAB_RECORD_FIELDS[0],
  'agentStatusByPaneKey',
  'remoteAgentOrchestrationByHost',
  'runtimeAgentOrchestrationByPaneKey'
] as const

/** The pages this chat's agent and the workers started from it use, the one used last first. */
export function useChatLiveBrowserPages(
  sessionId: string,
  enabled: boolean
): readonly ChatLiveBrowserPage[] {
  const live = useLiveBrowserPages()
  const watching = enabled && live.size > 0
  // One text per page of this chat: its id, then its worker's name, if a worker has it.
  const owned = useAppStoreFieldsWhen(
    watching,
    workerKeys,
    useShallow((state) => {
      const contexts = selectVisibleAgentOrchestration(state)
      const chat = chatPaneKey(sessionId)
      const found: string[] = []
      for (const page of live.values()) {
        const worker = contexts[chatPaneKey(page.sessionId)]
        let pane: string | undefined = chatPaneKey(page.sessionId)
        for (let depth = 0; pane && pane !== chat && depth < MAX_WORKER_DEPTH; depth += 1) {
          pane = contexts[pane]?.parentPaneKey
        }
        if (pane === chat) {
          const name =
            page.sessionId === sessionId ? '' : (worker?.displayName ?? worker?.taskTitle)
          found.push(`${page.pageId}\n${name ?? ''}`)
        }
      }
      return found
    }),
    NONE
  )
  const records = useAppStoreFieldsWhen(
    owned.length > 0,
    ['browserPagesByWorkspace'],
    useShallow((state) =>
      owned.map((entry) => findPage(state.browserPagesByWorkspace, entry.split('\n', 1)[0]))
    ),
    null
  )
  return useMemo(
    () =>
      owned
        .flatMap((entry, index): ChatLiveBrowserPage[] => {
          const [pageId, name = ''] = entry.split('\n')
          const state = live.get(pageId)
          const page = records?.[index]
          return state && page
            ? [{ ...state, page, workerName: state.sessionId === sessionId ? null : name }]
            : []
        })
        .toReversed(),
    [live, owned, records, sessionId]
  )
}
