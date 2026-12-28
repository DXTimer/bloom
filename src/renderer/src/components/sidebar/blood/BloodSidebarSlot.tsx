import type { ReactNode } from 'react'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { lazyWithPreload } from '@/app-shell/startup/lazy-with-retry'
import { useAppStoreKey } from '@/store/use-app-store-keys'

const BloodSidebar = lazyWithPreload(() => import('./BloodSidebar'))

/** Puts Blood where the React sidebar's sections are while its setting is on; if Blood fails, they come back. */
export function BloodSidebarSlot({
  enabled,
  children
}: {
  enabled: boolean
  children: ReactNode
}): React.JSX.Element {
  const on = useAppStoreKey(
    'settings',
    (settings) =>
      enabled &&
      settings?.experimentalUnifiedSidebar === true &&
      settings.experimentalBloodSidebar === true
  )
  return on ? (
    <RecoverableRenderErrorBoundary
      boundaryId="sidebar.blood"
      surface="sidebar"
      fallback={() => <>{children}</>}
    >
      <BloodSidebar.WithFallback recoveryEnabled fallback={null} />
    </RecoverableRenderErrorBoundary>
  ) : (
    <>{children}</>
  )
}
