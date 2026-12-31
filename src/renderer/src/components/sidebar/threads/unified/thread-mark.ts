import {
  AGENT_LIST_STATUS_RANK,
  type AgentListStatus
} from '#shared/agent-status/presentation/agent-list-status'
import { activityThreadStatusId } from '../../../activity/threads/activity-thread-presentation'
import type { SidebarThread } from '../thread-record'

/** A state's sign, or a failure that waits for usage to reset. */
export type ThreadMark = AgentListStatus | 'limited'

export function threadStarted(thread: SidebarThread): boolean {
  return Boolean(thread.latestEvent || thread.currentAgentState || thread.paneEntry)
}

// Claude's CLI reports its limit only in the words of a rate-limit error.
const CLAUDE_LIMIT_LINE = /\bhit your (?:[\w-]+ )*limit\b|\busage limit\b/i

function hitUsageLimit(thread: SidebarThread): boolean {
  const entry = thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry
  const failure = entry?.mainAgent?.failure
  return (
    failure !== undefined &&
    (failure.usageLimit !== undefined ||
      failure.error === 'usage_limit_exceeded' ||
      (failure.error === 'rate_limit' && CLAUDE_LIMIT_LINE.test(failure.message ?? '')))
  )
}

/** What a thread says about itself; a read finish, a closed thread and one that is only unread say nothing. */
export function threadMark(thread: SidebarThread): ThreadMark | undefined {
  const state = threadStarted(thread) && !thread.saved ? activityThreadStatusId(thread) : 'idle'
  if (state === 'failed' && hitUsageLimit(thread)) {
    return 'limited'
  }
  return state === 'idle' || (state === 'done' && !thread.unread) ? undefined : state
}

const rank = (mark: ThreadMark) => AGENT_LIST_STATUS_RANK[mark === 'limited' ? 'failed' : mark]

export function worstThreadMark(threads: readonly SidebarThread[]): ThreadMark | undefined {
  return threads
    .flatMap((thread) => threadMark(thread) ?? [])
    .toSorted((a, b) => rank(a) - rank(b))[0]
}
