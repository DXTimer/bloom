import { useMemo } from 'react'
import { getKnownExecutionHostIdForWorktree } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { workspaceOwnerKeys } from '@/lib/workspace/ownership/worktree-runtime-owner-state'
import { useAppStoreFieldsWhen } from '@/store/use-app-store-keys'
import {
  parseExecutionHostId,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '#shared/execution-host/execution-host'
import type { WorkerPlace } from './worker-server'

/** Where a worker runs: the server its record names, else its workspace's computer, else `ownHostId`,
 *  the one that has the chat it works for. */
export function useWorkerPlace({
  ownHostId,
  hostEnvironmentId,
  hostName,
  worktreeId
}: {
  ownHostId: ExecutionHostId
  hostEnvironmentId?: string
  hostName?: string | null
  worktreeId?: string
}): WorkerPlace {
  const known = useAppStoreFieldsWhen(
    worktreeId !== undefined && !hostEnvironmentId,
    workspaceOwnerKeys,
    (state) => getKnownExecutionHostIdForWorktree(state, worktreeId),
    null
  )
  return useMemo(() => {
    if (hostEnvironmentId) {
      return { hostId: toRuntimeExecutionHostId(hostEnvironmentId), hostName }
    }
    const own = parseExecutionHostId(ownHostId)
    return {
      hostId: known ?? ownHostId,
      sshEnvironmentId: own?.kind === 'runtime' ? own.environmentId : null
    }
  }, [hostEnvironmentId, hostName, known, ownHostId])
}
