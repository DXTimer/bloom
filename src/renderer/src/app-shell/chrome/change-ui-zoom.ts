import {
  stepUIZoomLevel,
  zoomLevelToPercent,
  type UIZoomDirection
} from '../../../../shared/app-lifecycle/windows/ui-zoom-level'
import { applyUIZoom } from './ui-zoom'
import { dispatchZoomLevelChanged } from './zoom-events'

export function uiZoomSteps(level: number): {
  percent: number
  canZoomIn: boolean
  canZoomOut: boolean
} {
  const percent = zoomLevelToPercent(level)
  // Percents, because Chromium returns a level with a small rounding error.
  return {
    percent,
    canZoomIn: zoomLevelToPercent(stepUIZoomLevel(level, 'in')) > percent,
    canZoomOut: zoomLevelToPercent(stepUIZoomLevel(level, 'out')) < percent
  }
}

/** Steps this window's zoom, saves it and shows the new percentage. */
export function changeUIZoom(direction: UIZoomDirection): void {
  const next = stepUIZoomLevel(window.api.ui.getZoomLevel(), direction)
  applyUIZoom(next)
  void window.api.ui.set({ uiZoomLevel: next })
  dispatchZoomLevelChanged({ type: 'ui', ...uiZoomSteps(next), zoom: changeUIZoom })
}
