import type { ITheme } from '@xterm/xterm'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-identity'
import { windowLook } from '#shared/settings/blood-sidebar-layout'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import { DEFAULT_TERMINAL_THEME_LIGHT } from '#shared/terminal-themes/terminal-theme-defaults'

// xterm needs a plain color; the same as --background in assets/looks/studio.css.
const LIGHT_GROUND = { studio: '#faf8f5', 'frosted-islands': null } as const

/** Orca's default light terminal takes the look's panel color; a picked theme or background stays. */
export function withLookTerminalGround(
  settings: Partial<GlobalSettings>,
  {
    useLightVariant,
    themeName,
    theme
  }: {
    useLightVariant: boolean
    themeName: string
    theme: ITheme | null
  }
): ITheme | null {
  const look = isMainWindow() ? windowLook(settings as GlobalSettings) : null
  const ground = look && LIGHT_GROUND[look]
  return theme &&
    ground &&
    useLightVariant &&
    themeName === DEFAULT_TERMINAL_THEME_LIGHT &&
    !settings.terminalColorOverridesLight?.background?.trim()
    ? { ...theme, background: ground }
    : theme
}
