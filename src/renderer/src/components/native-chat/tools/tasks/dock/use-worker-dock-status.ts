import { useCallback, useMemo } from 'react'
import { plainMessage, rawStatusMessage } from '@/components/bots/answer-card/worker-last-message'
import type { AppState } from '@/store/types'
import { useAppStoreKeyWhen } from '@/store/use-app-store-keys'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import type { WorkerDockRowView } from './WorkerDockRow'

/** What an orchestration worker's own pane reports, unless that pane has gone on to other work. */
function statusOf(
  row: WorkerDockRowView | undefined,
  statuses: AppState['agentStatusByPaneKey']
): AgentStatusEntry | undefined {
  const status = row?.kind === 'worker' && row.paneKey ? statuses.get(row.paneKey) : undefined
  const reused = status?.orchestration && status.orchestration.dispatchId !== row?.dispatchId
  return reused ? undefined : status
}

export function useWorkerDockStatus(
  row: WorkerDockRowView | undefined
): AgentStatusEntry | undefined {
  return useAppStoreKeyWhen(
    row?.paneKey !== undefined,
    'agentStatusByPaneKey',
    useCallback((statuses) => statusOf(row, statuses), [row]),
    undefined
  )
}

/** The last thing a worker said, in plain words; never the command it runs. */
export function useWorkerDockLastMessage(row: WorkerDockRowView | undefined): string {
  const said = useAppStoreKeyWhen(
    row?.kind === 'worker' && row.paneKey !== undefined,
    'agentStatusByPaneKey',
    useCallback(
      (statuses) => {
        const status = statusOf(row, statuses)
        return status ? rawStatusMessage(status) : ''
      },
      [row]
    ),
    ''
  )
  return useMemo(() => plainMessage(said), [said])
}

/** A question or permission in the worker's own chat waits on the owner, who can answer it there, also
 *  where the host only says that the worker waits. */
export function useWorkerDockShownRow(
  row: WorkerDockRowView | undefined
): WorkerDockRowView | undefined {
  const waits = row?.kind === 'worker' && (row.state === 'waiting' || row.state === 'coordinator')
  const asks = useAppStoreKeyWhen(
    waits && row.paneKey !== undefined,
    'agentStatusByPaneKey',
    useCallback(
      (statuses) => {
        const state = statusOf(row, statuses)?.state
        return state === 'blocked' || state === 'waiting'
      },
      [row]
    ),
    false
  )
  return useMemo(
    () => (row && waits && asks ? { ...row, state: 'needs-you' } : row),
    [row, waits, asks]
  )
}
