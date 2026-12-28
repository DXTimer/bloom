import type { ReactNode } from 'react'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { lazyWithPreload } from '@/app-shell/startup/lazy-with-retry'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { GlobalSettings } from '#shared/settings/global-settings-types'

const BloodWindowHost = lazyWithPreload(() => import('./BloodWindowHost'))
const BloodSidebar = lazyWithPreload(() => import('./BloodSidebar'))

type BloodSettings = Pick<
  GlobalSettings,
  'experimentalUnifiedSidebar' | 'experimentalBloodSidebar'
> | null

const bloodOn = (settings: BloodSettings): boolean =>
  settings?.experimentalUnifiedSidebar === true && settings.experimentalBloodSidebar === true

/** Keeps the sidebar's own window open while that layout is chosen and the sidebar is not closed. */
export function BloodWindowSlot({ enabled }: { enabled: boolean }): React.JSX.Element | null {
  const detached = useAppStoreKey(
    'settings',
    (settings) => bloodOn(settings) && settings?.bloodSidebarLayout !== 'attached'
  )
  const open = useAppStoreKey('sidebarOpen')
  // A full-screen window has a desktop to itself, which a second window cannot join.
  const fullScreen = useAppStoreKey('isFullScreen')
  return enabled && detached && open && !fullScreen ? (
    <RecoverableRenderErrorBoundary
      boundaryId="sidebar.bloodWindow"
      surface="sidebar"
      fallback={() => null}
    >
      <BloodWindowHost.WithFallback recoveryEnabled fallback={null} />
    </RecoverableRenderErrorBoundary>
  ) : null
}

/** Puts Blood where the React sidebar's sections are while its setting is on; if Blood fails, they come back. */
export function BloodSidebarSlot({
  enabled,
  children
}: {
  enabled: boolean
  children: ReactNode
}): React.JSX.Element | null {
  const on = useAppStoreKey('settings', (settings) => enabled && bloodOn(settings))
  const inWindow = useAppStoreKey('bloodSidebarInWindow')
  if (inWindow) {
    return null
  }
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
