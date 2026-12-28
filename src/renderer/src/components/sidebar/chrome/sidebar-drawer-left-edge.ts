import { FLOATING_SIDEBAR_GAP } from '@/components/app-rail/app-rail-layout'

/** Where a drawer that opens beside the workspace list starts: right of the app rail and, when open, the list. */
export function resolveSidebarDrawerLeftEdge({
  sidebarOpen,
  sidebarWidth,
  railWidth,
  floats
}: {
  sidebarOpen: boolean
  sidebarWidth: number
  railWidth: number
  floats: boolean
}): { left: number; leftCss: string } {
  const listLeftCss = `var(--workspace-sidebar-live-width, ${sidebarWidth}px)`
  if (!sidebarOpen) {
    return { left: railWidth, leftCss: `${railWidth}px` }
  }
  const before = railWidth + (floats ? 2 * FLOATING_SIDEBAR_GAP : 0)
  return {
    left: before + sidebarWidth,
    leftCss: before > 0 ? `calc(${before}px + ${listLeftCss})` : listLeftCss
  }
}
