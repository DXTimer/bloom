import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app, nativeImage, systemPreferences } from 'electron'
import lightIcon from '../../../../resources/bloom/icon-light.png?asset'
import darkIcon from '../../../../resources/bloom/icon-dark.png?asset'

let subscription: number | null = null

function drawStandardDockIcon(): void {
  // An icon style chosen in System Settings (dark, clear, tinted) is the system's to draw; only its default stays light.
  const dark =
    systemPreferences.getUserDefault('AppleInterfaceStyle', 'string') === 'Dark' &&
    !systemPreferences.getUserDefault('AppleIconAppearanceTheme', 'string')
  // Bloom's bundle holds the layered icon and its own dark picture, with DEV or TEST on it; a bare Electron has neither.
  const ownDark = join(process.resourcesPath, 'icon-dark.png')
  const bundled = existsSync(ownDark)
  if (dark) {
    app.dock?.setIcon(nativeImage.createFromPath(bundled ? ownDark : darkIcon))
  } else {
    // An empty image gives the Dock back to the bundle's icon.
    app.dock?.setIcon(bundled ? nativeImage.createEmpty() : nativeImage.createFromPath(lightIcon))
  }
}

/** Shows Bloom's icon in the Dock and keeps it light or dark with macOS, not with the theme of the app. */
export function followMacAppearanceInDock(): void {
  drawStandardDockIcon()
  subscription ??= systemPreferences.subscribeNotification(
    'AppleInterfaceThemeChangedNotification',
    drawStandardDockIcon
  )
}

export function stopFollowingMacAppearanceInDock(): void {
  if (subscription !== null) {
    systemPreferences.unsubscribeNotification(subscription)
    subscription = null
  }
}
