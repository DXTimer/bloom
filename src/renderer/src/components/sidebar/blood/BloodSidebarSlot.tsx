import type { ReactNode } from 'react'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { lazyWithPreload } from '@/app-shell/startup/lazy-with-retry'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { drawsSidebarInBlood } from '#shared/settings/blood-sidebar-layout'

const BloodWindowHost = lazyWithPreload(() => import('./BloodWindowHost'))
const BloodSidebar = lazyWithPreload(() => import('./BloodSidebar'))

/** Not used: opened the sidebar as a window of its own. Mount it in the sidebar to have that back. */
export function BloodWindowSlot({ enabled }: { enabled: boolean }): React.JSX.Element | null {
  const detached = useAppStoreKey('settings', drawsSidebarInBlood)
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

/** Puts Blood where the React sidebar's sections are while its setting is on; if Blood fails, they come back.
 *  While `covered` the children show instead, and Blood keeps its place, scroll and folds underneath. */
export function BloodSidebarSlot({
  enabled,
  covered,
  children
}: {
  enabled: boolean
  covered: boolean
  children: ReactNode
}): React.JSX.Element | null {
  const on = useAppStoreKey('settings', (settings) => enabled && drawsSidebarInBlood(settings))
  const wasShown = useLatchedOpen(on && !covered)
  const inWindow = useAppStoreKey('bloodSidebarInWindow')
  if (inWindow) {
    return null
  }
  if (!on || (covered && !wasShown)) {
    return <>{children}</>
  }
  return (
    <RecoverableRenderErrorBoundary
      boundaryId="sidebar.blood"
      surface="sidebar"
      fallback={() => <>{children}</>}
    >
      <BloodSidebar.WithFallback recoveryEnabled fallback={null} covered={covered} />
      {covered ? children : null}
    </RecoverableRenderErrorBoundary>
  )
}
