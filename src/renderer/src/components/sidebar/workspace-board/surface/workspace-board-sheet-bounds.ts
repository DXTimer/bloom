import { trackSidebarLiveWidth } from '../../chrome/sidebar-live-width'

const MIN_DOCKED_BOARD_WIDTH = 320
const BOARD_RIGHT_EDGE = '--workspace-board-right-edge'
// studio.css lays the sheet exactly over the center panel with these.
const BOARD_LEFT_EDGE = '--workspace-board-left-edge'
const BOARD_BOTTOM_GAP = '--workspace-board-bottom-gap'

/** Board sheets start at the workspace sidebar; this tracks where the center column ends. */
export function trackWorkspaceBoardBounds(element: HTMLElement | null): (() => void) | undefined {
  if (!element) {
    return
  }

  const stopTrackingSidebar = trackSidebarLiveWidth(element)
  const workspace = element.ownerDocument.querySelector('[data-workspace-shell-content]')
  if (!workspace) {
    return stopTrackingSidebar
  }

  let lastEdges: string | null = null
  // Why: ResizeObserver's initial delivery runs before first paint, so no synchronous sync is needed.
  const observer = new ResizeObserver(() => {
    const { left, right, bottom } = workspace.getBoundingClientRect()
    const gap = element.ownerDocument.documentElement.clientHeight - bottom
    const next = `${left} ${right} ${gap}`
    if (next === lastEdges) {
      return
    }
    lastEdges = next
    element.style.setProperty(BOARD_RIGHT_EDGE, `${right}px`)
    element.style.setProperty(BOARD_LEFT_EDGE, `${left}px`)
    element.style.setProperty(BOARD_BOTTOM_GAP, `${gap}px`)
  })
  observer.observe(workspace)
  return () => {
    observer.disconnect()
    stopTrackingSidebar?.()
  }
}

/** Ends the sheet at the tracked right edge; without it the width falls back to the viewport. */
export function workspaceBoardSheetWidth(drawerLeftCss: string): string {
  return `min(max(var(${BOARD_RIGHT_EDGE}, 100vw) - ${drawerLeftCss}, ${MIN_DOCKED_BOARD_WIDTH}px), 100vw - ${drawerLeftCss}, 1294px)`
}
