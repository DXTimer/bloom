import { createContext, useContext } from 'react'
import { useWorkerPlace } from '@/components/bots/answer-card/use-worker-place'
import type { WorkerPlace } from '@/components/bots/answer-card/worker-server'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '#shared/execution-host/execution-host'
import { useWorkerDockStatus } from './use-worker-dock-status'
import type { WorkerDockRowView } from './WorkerDockRow'

/** The computer that has the chat of this list. */
export const WorkerDockHost = createContext<ExecutionHostId>(LOCAL_EXECUTION_HOST_ID)

/** Where a listed worker runs. */
export function useWorkerDockPlace(row: WorkerDockRowView): WorkerPlace {
  const { hostEnvironmentId, hostName } = row
  const ownHostId = useContext(WorkerDockHost)
  const worktreeId = useWorkerDockStatus(row)?.worktreeId
  return useWorkerPlace({ ownHostId, hostEnvironmentId, hostName, worktreeId })
}
