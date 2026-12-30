import { useEffect } from 'react'
import type { PaneManager } from '@/lib/pane-manager/pane-manager'
import type { ManagedPane } from '@/lib/pane-manager/pane-manager-types'
import type { UIZoomDirection } from '../../../../../shared/app-lifecycle/windows/ui-zoom-level'
import { dispatchZoomLevelChanged } from '@/app-shell/chrome/zoom-events'
import { subscribeTerminalZoom } from '@/app-shell/chrome/zoom-dispatch'
import { safeFit } from '@/lib/pane-manager/terminal-fit/pane-fit'
import { overridePendingPaneMetricOptions } from '@/lib/pane-manager/terminal-fit/pane-metric-options-deferral'
import { getPaneOwnedActiveHelperTextarea } from '../input/focus/regular-terminal-focus-ownership'
import {
  clearTerminalFontSizeOverride,
  getTerminalFontSizeOverride,
  setTerminalFontSizeOverride
} from './terminal-font-size-overrides'

type FontZoomDeps = {
  isActive: boolean
  containerRef: React.RefObject<HTMLElement | null>
  managerRef: React.RefObject<PaneManager | null>
  settingsRef: React.RefObject<{ terminalFontSize?: number } | null>
}

export function useTerminalFontZoom({
  isActive,
  containerRef,
  managerRef,
  settingsRef
}: FontZoomDeps): void {
  useEffect(() => {
    if (!isActive) {
      return
    }
    const MIN_FONT_SIZE = 8
    const MAX_FONT_SIZE = 32
    const FONT_SIZE_STEP = 1

    const zoomPane = (pane: ManagedPane, direction: UIZoomDirection): void => {
      const globalSize = settingsRef.current?.terminalFontSize ?? 14
      const currentSize = getTerminalFontSizeOverride(pane.leafId) ?? globalSize

      let nextSize: number
      if (direction === 'reset') {
        nextSize = globalSize
        clearTerminalFontSizeOverride(pane.leafId)
      } else {
        nextSize =
          direction === 'in'
            ? Math.min(MAX_FONT_SIZE, currentSize + FONT_SIZE_STEP)
            : Math.max(MIN_FONT_SIZE, currentSize - FONT_SIZE_STEP)
        setTerminalFontSizeOverride(pane.leafId, nextSize)
      }

      pane.terminal.options.fontSize = nextSize
      // Fold zoom into parked metrics before safeFit flushes them, or the captured font size overwrites it.
      overridePendingPaneMetricOptions(pane, { fontSize: nextSize })
      safeFit(pane)

      dispatchZoomLevelChanged({
        type: 'terminal',
        percent: Math.round((nextSize / globalSize) * 100),
        canZoomIn: nextSize < MAX_FONT_SIZE,
        canZoomOut: nextSize > MIN_FONT_SIZE,
        zoom: (next) => {
          // The pane can close while its bubble is still up.
          const live = managerRef.current?.getPanes().find(({ leafId }) => leafId === pane.leafId)
          if (live) {
            zoomPane(live, next)
          }
        }
      })
    }

    return subscribeTerminalZoom((direction) => {
      const container = containerRef.current
      if (!container || !getPaneOwnedActiveHelperTextarea(container, document.activeElement)) {
        return
      }
      const pane = managerRef.current?.getActivePane()
      if (pane) {
        zoomPane(pane, direction)
      }
    })
  }, [containerRef, isActive, managerRef, settingsRef])
}
