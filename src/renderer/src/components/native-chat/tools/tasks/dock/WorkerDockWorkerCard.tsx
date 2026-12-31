import { useWorkerChatTarget, WorkerCardContent } from '@/components/bots/answer-card/WorkerCard'
import { WorkerResources } from '@/components/bots/answer-card/WorkerResources'
import type { WorkerCardState } from '@/components/bots/answer-card/worker-card-state'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { useWorkerDockStatus } from './use-worker-dock-status'
import { workerDockStateLabel } from './worker-dock-labels'
import { useWorkerDockPlace } from './use-worker-dock-place'
import type { WorkerDockRowView } from './WorkerDockRow'

function cardState(row: WorkerDockRowView, t: Translate): WorkerCardState {
  if (row.retired) {
    return { kind: 'finished', at: row.changedAt ?? undefined }
  }
  switch (row.state) {
    case 'needs-you':
      return { kind: 'needs-you' }
    case 'failed':
    case 'unexpected':
      return { kind: 'failed' }
    case 'running': {
      const since = row.startedAt ?? row.changedAt
      return since === null
        ? { kind: 'other', words: workerDockStateLabel(t, row.state) }
        : { kind: 'working', since }
    }
    case 'idle':
      return { kind: 'idle' }
    case 'starting':
    case 'waiting':
    case 'saving':
    case 'stopping':
    case 'unavailable':
    case 'coordinator':
      return { kind: 'other', words: workerDockStateLabel(t, row.state) }
  }
}

/** The Bots list's card of a worker, for a row of the running list. */
export function WorkerDockWorkerCard({
  row,
  onOpen
}: {
  row: WorkerDockRowView
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const entry = useWorkerDockStatus(row)
  const { paneKey } = row
  const target = useWorkerChatTarget(paneKey, entry?.worktreeId)
  const place = useWorkerDockPlace(row)
  const state = cardState(row, t)
  const sessionId = paneKey ? chatPaneKeySessionId(paneKey) : null
  const isOver = state.kind === 'finished' || state.kind === 'failed'
  return (
    <WorkerCardContent
      title={row.title || row.name}
      state={state}
      place={place}
      sessionId={sessionId}
      target={target}
      entry={entry}
      onOpen={onOpen}
      after={
        !isOver && paneKey && target?.kind === 'local' ? (
          <WorkerResources sessionId={sessionId} paneKey={paneKey} />
        ) : null
      }
    />
  )
}
