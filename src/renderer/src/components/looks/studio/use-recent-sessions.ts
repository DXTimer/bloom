import { useMemo } from 'react'
import type { SidebarThread } from '@/components/sidebar/threads/thread-record'
import { useCurrentThreads } from '@/components/sidebar/threads/unified/use-current-threads'
import { useListedThreads } from '@/components/sidebar/threads/unified/use-listed-threads'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { RECENT_SESSIONS_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { useFrontSession } from './use-front-session'

const RECENT = 4

/** The sessions used last, whatever their project. */
export function useRecentSessions(): {
  recent: readonly SidebarThread[]
  frontKey: string | undefined
  folded: boolean
} {
  const active = useCurrentThreads(useListedThreads('none', false).active)
  const front = useFrontSession()
  const folded = useAppStoreKey('collapsedGroups', (groups) =>
    groups.has(RECENT_SESSIONS_GROUP_KEY)
  )
  const recent = useMemo(
    () =>
      active
        .filter((thread) => !thread.plainTerminal)
        .toSorted((a, b) => b.latestTimestamp - a.latestTimestamp)
        .slice(0, RECENT),
    [active]
  )
  return { recent, frontKey: front?.paneKey, folded }
}
