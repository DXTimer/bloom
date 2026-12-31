import { useMemo } from 'react'
import { useFrontThreadKey } from '@/components/sidebar/threads/use-front-thread-key'
import type { SidebarThread } from '@/components/sidebar/threads/thread-record'
import { useCurrentThreads } from '@/components/sidebar/threads/unified/use-current-threads'
import { useUnifiedThreads } from '@/components/sidebar/threads/unified/unified-threads-store'

/** The thread of the tab in front, if that tab has one. */
export function useFrontSession(): SidebarThread | undefined {
  const threads = useUnifiedThreads((state) => state.threads)
  const key = useFrontThreadKey(
    true,
    (tabId) => threads.find((thread) => thread.tab.id === tabId)?.paneKey
  )
  const front = useMemo(() => threads.filter((thread) => thread.paneKey === key), [threads, key])
  return useCurrentThreads(front)[0]
}
