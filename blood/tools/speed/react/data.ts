// The same threads as made_threads() in blood/sidebar/model.blood. Change both together.
import type { AgentStatusState } from '#shared/agent-status/contracts/agent-status-types'
import type { Repo } from '#shared/repository/repo-types'
import type { Worktree } from '#shared/worktree/types'
import { makeWorktree } from '../../../../src/renderer/src/components/sidebar/worktree-card-slot-fixture-seeds'
import { closedThread } from '../../../../src/renderer/src/components/sidebar/threads/closed-thread'
import type { SidebarThread } from '../../../../src/renderer/src/components/sidebar/threads/thread-record'

const MIN = 60_000
const TITLES = [
  'Which runner should this use?',
  'Fix the failing totals in the checkout summary',
  'Added the currency test',
  'Updated the guide',
  'A closed thread from before',
  'Audit the lockfile',
  'Explain the feature flags',
  'Move icons to a sprite',
  'Fuzz the retry timer',
  'Retry failed card payments',
  'Old checkout spike'
]
const AGENTS = ['claude', 'codex', 'gemini'] as const
const COLORS = ['#8b5cf6', '#2563eb', '#16a34a']
const WORKSPACES = 5

export const projectCount = (n: number): number =>
  n <= 10 ? 2 : n <= 100 ? 5 : n <= 1000 ? 20 : 50

type State = AgentStatusState | 'failed'

/** Status by position: 1 in 10 needs you, 1 failed, 2 unread, 1 closed, the rest finished and read. */
function stateOf(
  i: number,
  count: number,
  working: number
): { state: State; unread: boolean; closed: boolean } {
  // The place in its project counts too, so every project holds every status.
  const k = ((i % count) + Math.floor(i / count)) % 10
  return {
    state: i < working ? 'working' : k === 0 ? 'blocked' : k === 1 ? 'failed' : 'done',
    unread: i >= working && (k === 2 || k === 3),
    closed: k === 4
  }
}

export function withStatus(thread: SidebarThread, state: State, unread: boolean): SidebarThread {
  const at = thread.latestTimestamp
  const live = state === 'working' || state === 'blocked' || state === 'waiting' ? state : null
  const entry = {
    state: live ?? ('done' as const),
    prompt: '',
    updatedAt: at,
    stateStartedAt: at,
    paneKey: thread.paneKey,
    stateHistory: [],
    agentType: thread.agentType,
    ...(state === 'failed'
      ? {
          mainAgent: {
            state: 'done' as const,
            outcome: 'failure' as const,
            stateStartedAt: at
          }
        }
      : {})
  }
  return {
    ...thread,
    currentAgentState: live,
    currentAgentEntry: live ? entry : null,
    paneEntry: live ? undefined : entry,
    unread
  }
}

export function makeData(n: number, working: number) {
  const now = Date.now()
  const count = projectCount(n)
  const repos: Repo[] = Array.from({ length: count }, (_, p) => ({
    id: `p${p}`,
    path: `/repo/p${p}`,
    displayName: `project-${p}`,
    badgeColor: COLORS[p % 3],
    repoIcon: {
      type: 'letters',
      text: String.fromCharCode(65 + Math.floor(p / 26), 65 + (p % 26))
    },
    addedAt: 0
  }))
  const worktreesByRepo: Record<string, Worktree[]> = {}
  for (const repo of repos) {
    worktreesByRepo[repo.id] = Array.from({ length: WORKSPACES }, (_, w) => ({
      ...makeWorktree({ id: `${repo.id}-w${w}`, name: `workspace-${w}`, agents: [] }, now),
      repoId: repo.id,
      path: `/repo/${repo.id}/w${w}`,
      isMainWorktree: w === 0
    }))
  }
  const threads: SidebarThread[] = []
  const closed: SidebarThread[] = []
  const archived: SidebarThread[] = []
  for (let i = 0; i < n; i++) {
    const repo = repos[i % count]
    const worktree = worktreesByRepo[repo.id][Math.floor(i / count) % WORKSPACES]
    const at = now - (1 + i * 3) * MIN
    const title = `${TITLES[i % TITLES.length]} ${i}`
    const agentType = AGENTS[i % 3]
    const { state, unread, closed: isClosed } = stateOf(i, count, working)
    if (isClosed) {
      closed.push(
        closedThread(
          {
            key: `t${i}`,
            host: 'local',
            workspace: worktree.id,
            agent: agentType,
            title,
            at,
            chat: null,
            provider: 'session',
            pane: 'gone'
          },
          worktree,
          { repos }
        )
      )
      continue
    }
    const base: SidebarThread = {
      paneKey: `launch-t${i}`,
      paneTitle: title,
      worktree,
      repo,
      tab: {
        id: `t${i}`,
        ptyId: null,
        worktreeId: worktree.id,
        title: agentType,
        customTitle: null,
        color: null,
        sortOrder: 0,
        createdAt: at
      },
      agentType,
      currentAgentState: null,
      currentAgentEntry: null,
      responsePreview: '',
      latestTimestamp: at,
      latestEvent: null,
      events: [],
      unread: false
    }
    const done = i % 12 === 11
    ;(done ? archived : threads).push(withStatus(base, state, unread && !done))
  }
  return { repos, worktreesByRepo, threads, closed, archived }
}
