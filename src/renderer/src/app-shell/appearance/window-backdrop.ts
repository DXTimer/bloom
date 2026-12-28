import { useThemeBackgroundStore } from '@/store/appearance/theme-background'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useAppStore } from '@/store'
import { windowLook } from '../../../../shared/settings/blood-sidebar-layout'
import { activeWindowMaterial } from './window-material-runtime'

/** Something paints under translucent terminals: the window material (fixed per window) or a theme background image,
 *  or the ground of the Frosted Islands look. */
export function windowBackdropActive(): boolean {
  return (
    activeWindowMaterial() !== 'off' ||
    useThemeBackgroundStore.getState().active ||
    windowLook(useAppStore.getState().settings) === 'frosted-islands'
  )
}

export function useWindowBackdropActive(): boolean {
  const themeBackgroundActive = useThemeBackgroundStore((state) => state.active)
  const frosted = useAppStoreKey('settings', windowLook) === 'frosted-islands'
  return activeWindowMaterial() !== 'off' || themeBackgroundActive || frosted
}
