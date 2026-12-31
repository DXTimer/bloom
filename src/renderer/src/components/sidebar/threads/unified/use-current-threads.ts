import { useMemo } from 'react'
import { useShallow } from '@/store/shallow'
import type { SidebarThread } from '../thread-record'
import { currentThread, inWorkspaceOf, useUnifiedThreads } from './unified-threads-store'

/** The list only follows membership and order, and Orca's rows read their own words and state. Who draws
 *  from the list itself reads them here. */
export function useCurrentThreads(listed: readonly SidebarThread[]): readonly SidebarThread[] {
  const now = useUnifiedThreads(
    useShallow((state) => listed.map((thread) => currentThread(state, thread)))
  )
  return useMemo(
    () => now.map((thread, at) => (listed[at] ? inWorkspaceOf(thread, listed[at]) : thread)),
    [now, listed]
  )
}
