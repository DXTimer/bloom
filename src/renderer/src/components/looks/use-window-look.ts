import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { windowLook } from '#shared/settings/blood-sidebar-layout'

/** The look whose own parts this window shows; windows for one workspace or bot keep Orca's. */
export function useWindowLook(): ReturnType<typeof windowLook> {
  const look = useAppStoreKey('settings', windowLook)
  return isMainWindow() ? look : null
}
