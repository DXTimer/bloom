import type { DashboardAgentRow } from '@/lib/agent-status/presentation/dashboard-agent-row'
import { agentVerdictDisplayMark } from '#shared/agent-status/lifecycle/agent-main-agent-verdict'
import type { BotWorkspaceTask } from '#shared/bots/chat-tree/bot-chat-tree'

export type WorkerCardState =
  | { kind: 'needs-you' }
  | { kind: 'working'; since: number }
  | { kind: 'finished'; at: number | undefined }
  | { kind: 'failed' }
  | { kind: 'idle' }

function rank({ state }: DashboardAgentRow): number {
  return state === 'blocked' || state === 'waiting' ? 0 : state === 'working' ? 1 : 2
}

/** The agents of a workspace themselves, without what they started inside their own session. */
export function workerAgents(rows: readonly DashboardAgentRow[]): DashboardAgentRow[] {
  return rows.filter(({ rowSource, lineage }) => rowSource !== 'subagent' && !lineage?.depth)
}

/** The agent the card speaks for: one that waits on the owner, else one at work, else the newest. */
export function leadWorkerAgent(rows: readonly DashboardAgentRow[]): DashboardAgentRow | undefined {
  return workerAgents(rows).toSorted(
    (a, b) => rank(a) - rank(b) || b.entry.updatedAt - a.entry.updatedAt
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
