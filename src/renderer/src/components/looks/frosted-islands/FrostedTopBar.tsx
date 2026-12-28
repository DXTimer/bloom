import type React from 'react'
import { RightSidebarToggle } from '@/app-shell/chrome/RightSidebarToggle'
import type { AppChromeLayout } from '@/app-shell/chrome/use-app-chrome-layout'

/** Orca's own header controls in one round bar over the whole width. */
export function FrostedTopBar({
  layout,
  leftControls
}: {
  layout: AppChromeLayout
  leftControls: React.ReactNode
}): React.JSX.Element {
  return (
    <header data-frosted-bar="" data-look-panel="" data-window-controls-inset="">
      <div className="h-full">{leftControls}</div>
      {layout.showRightSidebarControls ? <RightSidebarToggle /> : null}
    </header>
  )
}
