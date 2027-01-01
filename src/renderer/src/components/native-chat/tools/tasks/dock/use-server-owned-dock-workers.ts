import { useCallback, useMemo } from 'react'
import { statusOfDispatch } from '@/components/bots/answer-card/status-of-dispatch'
import { useShallow } from '@/store/shallow'
import type { AppState } from '@/store/types'
import { useAppStoreKeyWhen } from '@/store/use-app-store-keys'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import type { WorkerDockEntry, WorkerDockSnapshot } from '#shared/orchestration/dock/worker-dock'

type Identity = WorkerDockSnapshot['identities'][number]
type Live = Pick<WorkerDockEntry, 'state' | 'changedAt' | 'startedAt' | 'paneKey'>

const NONE: readonly Identity[] = []
const NO_STATUSES: (AgentStatusEntry | undefined)[] = []

function liveOf(status: AgentStatusEntry): Live {
  const { state, stateStartedAt, turnStartedAt, paneKey } = status
  return {
    paneKey,
    changedAt: stateStartedAt,
    startedAt: turnStartedAt ?? stateStartedAt,
    state:
      state === 'working'
        ? 'running'
        : state === 'blocked' || state === 'waiting'
          ? 'needs-you'
          : 'idle'
  }
}

/** The running workers a paired server owns, by id, with what each reports itself: this chat's host
 *  knows only that they were started. One that reports nothing now, as while its server is out of
 *  reach, stays as the host lists it. */
export function useServerOwnedDockWorkers(
  identities: readonly Identity[] | undefined
): ReadonlyMap<string, Live> {
  const owned = useMemo(() => {
    const running = identities?.filter(
      ({ hostEnvironmentId, state }) => hostEnvironmentId !== undefined && state === 'running'
    )
    return running?.length ? running : NONE
  }, [identities])
  const statuses = useAppStoreKeyWhen(
    owned.length > 0,
    'agentStatusByPaneKey',
    useShallow(
      useCallback(
        (all: AppState['agentStatusByPaneKey']) =>
          owned.map(({ dispatchId }) => statusOfDispatch(all, dispatchId)),
        [owned]
      )
    ),
    NO_STATUSES
  )
  return useMemo(
    () =>
      new Map(
        owned.flatMap(({ id }, at) => {
          const status = statuses[at]
          return status ? [[id, liveOf(status)] as const] : []
        })
      ),
    [owned, statuses]
  )
}
