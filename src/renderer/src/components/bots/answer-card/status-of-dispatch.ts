import type { AppState } from '@/store/types'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'

/** What a paired server's worker reports: the host that started it has no pane of it, but its status
 *  names the work it does. */
export function statusOfDispatch(
  statuses: AppState['agentStatusByPaneKey'],
  dispatchId: string
): AgentStatusEntry | undefined {
  for (const status of statuses.values()) {
    if (status.orchestration?.dispatchId === dispatchId) {
      return status
    }
  }
  return undefined
}
