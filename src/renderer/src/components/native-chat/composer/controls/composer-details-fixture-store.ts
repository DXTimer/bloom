import type { AppState } from '@/store/types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'

// Dev-only: a chat tab in a git checkout, for fixtures that show the composer's details.
export const COMPOSER_DETAILS_FIXTURE_TAB = 'composer-details-tab'

const repo: Repo = {
  id: 'composer-details',
  path: '/preview/my-app',
  displayName: 'my-app',
  badgeColor: '',
  addedAt: 1,
  kind: 'git',
  executionHostId: 'local'
}
const workspace: Worktree = {
  id: `${repo.id}::${repo.path}`,
  repoId: repo.id,
  hostId: 'local',
  instanceId: 'composer-details-instance',
  path: repo.path,
  displayName: 'my-app',
  branch: 'feat/onboarding',
  head: 'a1b2c3d4e5f6',
  isBare: false,
  isMainWorktree: true,
  comment: '',
  linkedIssue: null,
  linkedPR: null,
  linkedLinearIssue: null,
  isArchived: false,
  isUnread: false,
  isPinned: false,
  sortOrder: 0,
  lastActivityAt: 1
}

export const composerDetailsFixtureStore: Partial<AppState> = {
  repos: [repo],
  worktreesByRepo: { [repo.id]: [workspace] },
  unifiedTabsByWorktree: {
    [workspace.id]: [
      {
        id: COMPOSER_DETAILS_FIXTURE_TAB,
        entityId: 'composer-details-session',
        contentType: 'agent-session',
        agentSessionAgent: 'codex',
        worktreeId: workspace.id,
        groupId: 'preview',
        executionHostId: 'local',
        label: 'Chat',
        customLabel: null,
        color: null,
        sortOrder: 0,
        createdAt: 1
      }
    ]
  }
}
