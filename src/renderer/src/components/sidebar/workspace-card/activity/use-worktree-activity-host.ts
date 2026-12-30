import { findIndexedWorktrees } from '@/lib/workspace/ownership/worktree-runtime-owner-index'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { worktreeCopyOwnerKey } from '@/store/slices/worktrees/metadata/worktree-copy-review-clear'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'

/** The host whose agents a workspace's own card lists, also when several hosts have a copy of it. */
export function useWorktreeActivityHost(
  worktreeId: string,
  executionHostId: ExecutionHostId,
  runtimeOwnerEnvironmentId: string | undefined
): { hasHostCopies: boolean; activityHostId: ExecutionHostId } {
  const hasHostCopies = useAppStoreFields(['worktreesByRepo'], (state) => {
    const copies = findIndexedWorktrees(selectWorktreesByRepo(state), worktreeId)
    if (copies.length < 2) {
      return false
    }
    const firstOwner = worktreeCopyOwnerKey(copies[0])
    return copies.some((copy) => worktreeCopyOwnerKey(copy) !== firstOwner)
  })
  const runtimeOwner = runtimeOwnerEnvironmentId?.trim()
  const activityHostId =
    hasHostCopies && runtimeOwner ? toRuntimeExecutionHostId(runtimeOwner) : executionHostId
  return { hasHostCopies, activityHostId }
}
