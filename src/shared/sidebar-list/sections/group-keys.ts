import type { Worktree } from '../../worktree/types'
import { getWorktreeHostIdentity } from '../../worktree/host-qualified-identity'
import { UNGROUPED_PROJECT_GROUP_KEY } from '../../project/groups/project-groups'

const PROJECT_GROUP_KEY_PREFIX = 'project-group:'

export function getProjectGroupHeaderKey(groupId: string | null): string {
  return groupId ? `${PROJECT_GROUP_KEY_PREFIX}${groupId}` : UNGROUPED_PROJECT_GROUP_KEY
}

export function isProjectGroupHeaderKey(key: string): boolean {
  return key.startsWith(PROJECT_GROUP_KEY_PREFIX)
}

export const PINNED_GROUP_KEY = 'pinned'

export const BOTS_GROUP_KEY = 'bots'

/** The whole Projects section, foldable while the Bots section sits above it. */
export const PROJECTS_SECTION_GROUP_KEY = 'projects-section'

export const RECENT_SESSIONS_GROUP_KEY = 'recent-sessions'

/** Studio's Terminal panel, at the bottom of the right column. */
export const TERMINAL_PANEL_GROUP_KEY = 'terminal-panel'

/** Studio's Artifacts panel, above it. */
export const ARTIFACTS_PANEL_GROUP_KEY = 'artifacts-panel'

/** Studio's YouTube player, in the left or the right column. */
export const PLAYER_PANEL_GROUP_KEY = 'player-panel'

/** Repo, project, and project-group headers; never status, PR, pinned, lineage, or host sections. */
export function isProjectSectionGroupKey(key: string): boolean {
  return /^(?:repo|project):/.test(key) || isProjectGroupHeaderKey(key)
}

export function isPinnedSectionGroupKey(key: string): boolean {
  return /^pinned(?:$|:host:)/.test(key)
}

export function isProjectOrPinnedSectionGroupKey(key: string): boolean {
  return isPinnedSectionGroupKey(key) || isProjectSectionGroupKey(key)
}

export const ALL_GROUP_KEY = 'all'

export const OTHER_WINDOWS_GROUP_KEY = 'other-windows'

/** Headings that hold a window's whole list. */
export function isWholeListGroupKey(key: string): boolean {
  return [
    BOTS_GROUP_KEY,
    PROJECTS_SECTION_GROUP_KEY,
    RECENT_SESSIONS_GROUP_KEY,
    TERMINAL_PANEL_GROUP_KEY,
    ARTIFACTS_PANEL_GROUP_KEY,
    PLAYER_PANEL_GROUP_KEY,
    ALL_GROUP_KEY
  ].includes(key)
}

export const LINEAGE_GROUP_PREFIX = 'lineage:'

export function getLineageGroupKey(worktreeId: string): string {
  return `${LINEAGE_GROUP_PREFIX}${worktreeId}`
}

export function getWorktreeLineageGroupKey(worktree: Pick<Worktree, 'id' | 'hostId'>): string {
  return getLineageGroupKey(worktree.hostId ? getWorktreeHostIdentity(worktree) : worktree.id)
}
