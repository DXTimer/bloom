import { useAppStoreKey } from '@/store/use-app-store-keys'
import { SidebarWorktreeListDialogs } from '../worktree-list/rows/ProjectGroupDialogs'
import { handleOpenWorktreeVisibility } from '../worktree-list/rows/project-header-commands'
import type { BloodProjectTools } from './use-blood-projects'

const noInboxActions = new Map<string, never>()
const nothing = (): void => {}

/** The dialogs the menus lead to; they stand in the Orca window in both layouts. */
export function BloodDialogs({ projects }: { projects: BloodProjectTools }): React.JSX.Element {
  const repos = useAppStoreKey('repos')
  return (
    <SidebarWorktreeListDialogs
      dialogs={projects.dialogs}
      repos={repos}
      suppressExternalWorktreeInboxRepoKey={null}
      setSuppressExternalWorktreeInboxRepoKey={nothing}
      newExternalWorktreeInboxActionState={noInboxActions}
      onConfirmSuppressExternalWorktreeInbox={nothing}
      onOpenWorktreeVisibility={handleOpenWorktreeVisibility}
    />
  )
}
