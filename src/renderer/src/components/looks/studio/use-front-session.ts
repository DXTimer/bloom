import { useFrontThreadKey } from '@/components/sidebar/threads/use-front-thread-key'
import type { SidebarThread } from '@/components/sidebar/threads/thread-record'
import { useUnifiedThreads } from '@/components/sidebar/threads/unified/unified-threads-store'

/** The thread of the tab in front, if that tab has one. */
export function useFrontSession(): SidebarThread | undefined {
  const threads = useUnifiedThreads((state) => state.threads)
  const key = useFrontThreadKey(
    true,
    (tabId) => threads.find((thread) => thread.tab.id === tabId)?.paneKey
  )
  return threads.find((thread) => thread.paneKey === key)
}
