// The last line of a worker's hover card: what its own processes use now, as the resources popover reads it.
import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { MemorySnapshot } from '#shared/diagnostics/process-stats-types'
import { formatMemoryCompact } from '../../status-bar/resources/popover/resource-memory-format'
import { formatCpu } from '../../status-bar/resources/popover/resource-usage-metrics'
import { useResourceMemorySnapshot } from '../../status-bar/resources/use-resource-memory-snapshot'
import { useResourceViewVisible } from '../../status-bar/resources/use-resource-view-visible'

/** A reading from before the card opened may stand in this long for its first own one. */
const STILL_GOOD_MS = 4_000

export type WorkerProcesses = {
  /** Its chat, or for an agent in a terminal its pane. */
  sessionId: string | null
  paneKey: string | undefined
}

function readingOf(
  snapshot: MemorySnapshot | null,
  { sessionId, paneKey }: WorkerProcesses
): { cpu: number; memory: number } | undefined {
  for (const { chats, sessions } of snapshot?.worktrees ?? []) {
    const own = sessionId
      ? chats?.find((chat) => chat.agentSessionId === sessionId)
      : sessions.find((session) => paneKey !== undefined && session.paneKey === paneKey)
    if (own) {
      return own
    }
  }
  return undefined
}

/** Mounted only in an open card, so nothing is measured for it otherwise. */
function useWorkerReading(worker: WorkerProcesses) {
  const visible = useResourceViewVisible()
  useResourceMemorySnapshot(visible)
  const [openedAt] = useState(() => Date.now())
  const snapshot = useAppStoreKey('memorySnapshot')
  const failed = useAppStoreKey('memorySnapshotError', (error) => error !== null)
  const current = snapshot && snapshot.collectedAt > openedAt - STILL_GOOD_MS ? snapshot : null
  return { reading: readingOf(current, worker), waits: !current && !failed }
}

function ResourceWords({ reading }: { reading: ReturnType<typeof readingOf> }): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <span>
        {t('bots.answerCard.cpu', 'CPU {{value}}', { value: formatCpu(reading?.cpu ?? 0) })}
      </span>
      <span>
        {t('bots.answerCard.ram', 'RAM {{value}}', {
          value: formatMemoryCompact(reading?.memory ?? 0)
        })}
      </span>
    </>
  )
}

/** Without a reading it is not there. */
export function WorkerResources(worker: WorkerProcesses): React.JSX.Element | null {
  // Until the first reading is in, its place is kept, so the card does not grow under the pointer.
  const { reading, waits } = useWorkerReading(worker)
  if (!reading?.memory && !waits) {
    return null
  }
  return (
    <div
      data-worker-resources={reading ? '' : 'waiting'}
      className={cn(
        'flex gap-4 border-t border-border pt-2 text-xs leading-4 text-muted-foreground tabular-nums',
        !reading && 'invisible'
      )}
    >
      <ResourceWords reading={reading} />
    </div>
  )
}

/** The same among other words of the worker. */
export function WorkerResourceWords(worker: WorkerProcesses): React.JSX.Element | null {
  const { reading, waits } = useWorkerReading(worker)
  return !reading?.memory && !waits ? null : (
    <span
      data-worker-resources={reading ? '' : 'waiting'}
      className={cn('flex gap-2.5 tabular-nums', !reading && 'invisible')}
    >
      <ResourceWords reading={reading} />
    </span>
  )
}
