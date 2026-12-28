import { openHeaderCreateComposer } from '@/lib/workspace/creation/header-create-workspace-target'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { Repo } from '#shared/repository/repo-types'
import {
  handleOpenRepoSettings,
  handleOpenWorktreeVisibility,
  handleRemoveProject
} from '../worktree-list/rows/project-header-commands'
import type { RepoHeaderProjectActions } from '../worktree-list/rows/repo-header-project-actions'
import {
  useProjectGroupDialogs,
  type ProjectGroupDialogs
} from '../worktree-list/rows/use-project-group-dialogs'
import { useRepoHeaderProjectActions } from '../worktree-list/viewport/use-repo-header-project-actions'

export type BloodProjectTools = {
  actions: RepoHeaderProjectActions
  dialogs: ProjectGroupDialogs
}

/** What a project's or group's menu does, as in UnifiedThreadList. */
export function useBloodProjects(repoMap: Map<string, Repo>): BloodProjectTools {
  const settings = useAppStoreKey('settings')
  const repos = useAppStoreKey('repos')
  const projectGroups = useAppStoreKey('projectGroups')
  const dialogs = useProjectGroupDialogs({ repos, repoMap, projectGroups })
  const actions = useRepoHeaderProjectActions(
    {
      handleOpenRepoSettings,
      handleOpenWorktreeVisibility,
      handleCreateGroupFromRepo: dialogs.handleCreateGroupFromRepo,
      handleMoveProjectToGroup: dialogs.handleMoveProjectToGroup,
      handleRemoveProjectFromGroup: dialogs.handleRemoveProjectFromGroup,
      handleRemoveProject,
      handleCreateForRepo: openHeaderCreateComposer
    },
    settings
  )
  return { actions, dialogs }
}
