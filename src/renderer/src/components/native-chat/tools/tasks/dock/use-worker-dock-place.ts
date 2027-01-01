import { createContext, useContext } from 'react'
import { useWorkerPlace } from '@/components/bots/answer-card/use-worker-place'
import {
  useWorkerServer,
  type WorkerPlace,
  type WorkerServer
} from '@/components/bots/answer-card/worker-server'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '#shared/execution-host/execution-host'
import { useWorkerDockStatus } from './use-worker-dock-status'
import type { WorkerDockRowView } from './WorkerDockRow'

/** The computer that has the chat of this list. */
export const WorkerDockHost = createContext<ExecutionHostId>(LOCAL_EXECUTION_HOST_ID)

/** Where a listed worker runs. */
export function useWorkerDockPlace(row: WorkerDockRowView | undefined): WorkerPlace {
  const ownHostId = useContext(WorkerDockHost)
  const worktreeId = useWorkerDockStatus(row)?.worktreeId
  return useWorkerPlace({
    ownHostId,
    hostEnvironmentId: row?.hostEnvironmentId,
    hostName: row?.hostName,
    worktreeId
  })
}

/** The other computer a row's worker runs on. An agent or a command inside the chat itself has none. */
export function useWorkerDockServer(row: WorkerDockRowView | undefined): WorkerServer | null {
  const place = useWorkerDockPlace(row)
  return useWorkerServer(row?.kind === 'worker' ? place : null)
}
