import type { ITheme } from '@xterm/xterm'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-identity'
import { windowLook } from '#shared/settings/blood-sidebar-layout'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import {
  DEFAULT_TERMINAL_THEME_DARK,
  DEFAULT_TERMINAL_THEME_LIGHT
} from '#shared/terminal-themes/terminal-theme-defaults'

// xterm needs a plain color; the same as --background in assets/looks/studio.css.
const GROUND = { studio: { light: '#faf8f5', dark: '#23201d' }, 'frosted-islands': null } as const

/** Orca's default terminal takes the look's panel color; a picked theme or background stays. */
export function withLookTerminalGround(
  settings: Partial<GlobalSettings>,
  {
    mode,
    useLightVariant,
    themeName,
    theme
  }: {
    mode: 'light' | 'dark'
    useLightVariant: boolean
    themeName: string
    theme: ITheme | null
  }
): ITheme | null {
  const look = isMainWindow() ? windowLook(settings as GlobalSettings) : null
  // One dark theme for both modes stays dark in a light window.
  const slot = useLightVariant ? 'light' : 'dark'
  const ground = look && mode === slot ? GROUND[look]?.[slot] : null
  const [normal, overrides] =
    slot === 'light'
      ? [DEFAULT_TERMINAL_THEME_LIGHT, settings.terminalColorOverridesLight]
      : [DEFAULT_TERMINAL_THEME_DARK, settings.terminalColorOverrides]
  return theme && ground && themeName === normal && !overrides?.background?.trim()
    ? { ...theme, background: ground }
    : theme
}
