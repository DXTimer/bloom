import { Suspense } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'

const Groups = lazyWithRetry(() => import('./StudioSidebarGroups'))

/** Fetched only while the Studio look is on, so other looks start no slower. */
export function StudioSidebarGroup({
  which
}: {
  which: 'nav' | 'computers' | 'sessions'
}): React.JSX.Element {
  return (
    <Suspense fallback={null}>
      <Groups which={which} />
    </Suspense>
  )
}
