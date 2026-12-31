import type { DashboardAgentRow } from '@/lib/agent-status/presentation/dashboard-agent-row'
import { agentVerdictDisplayMark } from '#shared/agent-status/lifecycle/agent-main-agent-verdict'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import type { BotWorkspaceTask } from '#shared/bots/chat-tree/bot-chat-tree'

export type WorkerCardState =
  | { kind: 'needs-you' }
  | { kind: 'working'; since: number }
  | { kind: 'finished'; at: number | undefined }
  | { kind: 'failed' }
  | { kind: 'idle' }
  /** A passing state that only has words, such as stopping. */
  | { kind: 'other'; words: string }

function rank({ state }: DashboardAgentRow): number {
  return state === 'blocked' || state === 'waiting' ? 0 : state === 'working' ? 1 : 2
}

/** The agents of a workspace themselves, without what they started inside their own session. */
export function workerAgents(rows: readonly DashboardAgentRow[]): DashboardAgentRow[] {
  return rows.filter(({ rowSource, lineage }) => rowSource !== 'subagent' && !lineage?.depth)
}

/** The agent the card speaks for: one that waits on the owner, else the one with the row's task, else
 *  one at work, else the newest. */
export function leadWorkerAgent(
  rows: readonly DashboardAgentRow[],
  taskSessionId: string | undefined
): DashboardAgentRow | undefined {
  const own = taskSessionId ? chatPaneKey(taskSessionId) : undefined
  const place = (row: DashboardAgentRow): number =>
    rank(row) === 0 ? 0 : row.paneKey === own ? 1 : 1 + rank(row)
  return workerAgents(rows).toSorted(
    (a, b) => place(a) - place(b) || b.entry.updatedAt - a.entry.updatedAt
  )[0]
}

/** `doneAt` is the finish time on record, as the row shows it. */
export function workerCardState(
  lead: DashboardAgentRow | undefined,
  task: BotWorkspaceTask | undefined,
  { done, doneAt }: { done: boolean; doneAt: number | undefined }
): WorkerCardState {
  if (lead && rank(lead) === 0) {
    return { kind: 'needs-you' }
  }
  if (lead?.state === 'working') {
    return { kind: 'working', since: lead.entry.turnStartedAt ?? lead.entry.stateStartedAt }
  }
  if (task?.failed || (lead && agentVerdictDisplayMark(lead.entry) === 'failed')) {
    return { kind: 'failed' }
  }
  return done ? { kind: 'finished', at: doneAt } : { kind: 'idle' }
}
