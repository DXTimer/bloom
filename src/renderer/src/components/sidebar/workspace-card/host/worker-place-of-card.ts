import type { WorkerPlace } from '@/components/bots/answer-card/worker-server'
import {
  LOCAL_EXECUTION_HOST_ID,
  toSshExecutionHostId
} from '#shared/execution-host/execution-host'
import type { WorktreeCardController } from '../controller/use-worktree-card-controller'

/** Where the workers of a card's workspace run. */
export function workerPlaceOfCard({
  repo,
  runtimeHostId,
  sshOwnerEnvironmentId
}: Pick<WorktreeCardController, 'repo' | 'runtimeHostId' | 'sshOwnerEnvironmentId'>): WorkerPlace {
  return repo?.connectionId
    ? { hostId: toSshExecutionHostId(repo.connectionId), sshEnvironmentId: sshOwnerEnvironmentId }
    : { hostId: runtimeHostId ?? LOCAL_EXECUTION_HOST_ID }
}
