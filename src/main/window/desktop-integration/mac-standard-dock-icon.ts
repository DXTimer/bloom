import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app, nativeImage, systemPreferences } from 'electron'
import lightIcon from '../../../../resources/bloom/icon-light.png?asset'
import darkIcon from '../../../../resources/bloom/icon-dark.png?asset'

let subscription: number | null = null

function drawStandardDockIcon(): void {
  // Bloom's bundle holds its own two pictures, with DEV or TEST on them; a bare Electron does not.
  const ownLight = join(process.resourcesPath, 'icon-light.png')
  const ownDark = join(process.resourcesPath, 'icon-dark.png')
  const bundled = existsSync(ownLight) && existsSync(ownDark)
  // An icon style chosen in System Settings (dark, clear, tinted) is the system's to draw: an empty image leaves it to the bundle.
  if (bundled && systemPreferences.getUserDefault('AppleIconAppearanceTheme', 'string')) {
    app.dock?.setIcon(nativeImage.createEmpty())
    return
  }
  // Why always a picture: the Dock can keep showing the bundle's icon from before an update until it restarts.
  const dark = systemPreferences.getUserDefault('AppleInterfaceStyle', 'string') === 'Dark'
  const [light, night] = bundled ? [ownLight, ownDark] : [lightIcon, darkIcon]
  app.dock?.setIcon(nativeImage.createFromPath(dark ? night : light))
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
