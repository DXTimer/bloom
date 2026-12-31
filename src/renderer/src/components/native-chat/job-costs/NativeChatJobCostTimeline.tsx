import { useMemo } from 'react'
import type { AgentJournalRenderItem } from '#shared/agent-session/journal/agent-session-journal-types'
import { readAgentJournalTurn } from '#shared/agent-session/lifecycle/records/agent-session-turn-record'
import {
  agentTurnVerdict,
  type AgentTurnOutcome
} from '#shared/agent-status/lifecycle/agent-turn-outcome'
import { showsJobCostLine } from '#shared/job-costs/job-cost'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { NativeChatTimedRow } from '../conversation/slots/native-chat-timed-rows'
import { NativeChatJobCostLine } from './NativeChatJobCostLine'
import { useNativeChatJobCosts } from './use-native-chat-job-costs'

const CUT_OFF: ReadonlySet<AgentTurnOutcome> = new Set([
  'failure',
  'cancellation',
  'interruption',
  'unconfirmed'
])

function cutOffTurns(items: readonly AgentJournalRenderItem[]): string {
  return items
    .filter(({ body }) => {
      const turn = body.kind === 'turn' ? readAgentJournalTurn(body) : null
      // A turn ended for a newer message goes on in the next one.
      if (!turn || turn.steered) {
        return false
      }
      const verdict = agentTurnVerdict({ state: turn.state, outcome: turn.outcome ?? null })
      return verdict !== null && CUT_OFF.has(verdict)
    })
    .map(({ itemId }) => itemId)
    .join('\n')
}

/** Adds each finished job's cost line to the chat's timed rows, under the job's last turn. */
export function NativeChatJobCostTimeline({
  chat,
  journalItems,
  rows,
  children
}: {
  chat: { target: RuntimeClientTarget; sessionId: string; isVisible: boolean; isWorking: boolean }
  journalItems: readonly AgentJournalRenderItem[]
  rows: readonly NativeChatTimedRow[]
  children: (timedRows: readonly NativeChatTimedRow[]) => React.ReactNode
}): React.ReactNode {
  const shown = useAppStoreKey(
    'settings',
    (settings) => settings !== null && settings.nativeChatJobCostLine !== false
  )
  const jobs = useNativeChatJobCosts({
    target: chat.target,
    sessionId: chat.sessionId,
    active: shown && chat.isVisible,
    isWorking: chat.isWorking
  })
  // A string, so streamed text leaves the rows be.
  const cutOff = useMemo(() => cutOffTurns(journalItems), [journalItems])
  const timedRows = useMemo(() => {
    const stopped = new Set(cutOff.split('\n'))
    const lines = shown ? jobs.filter(showsJobCostLine) : []
    return lines.length === 0
      ? rows
      : [
          ...rows,
          ...lines.map((job): NativeChatTimedRow => ({
            key: `job-cost:${job.jobId}`,
            at: job.endedAt,
            closesTurn: [job.lastTurnItemId, ...(job.lastUserItemId ? [job.lastUserItemId] : [])],
            node: <NativeChatJobCostLine job={job} stopped={stopped.has(job.lastTurnItemId)} />
          }))
        ]
  }, [cutOff, jobs, rows, shown])
  return children(timedRows)
}
