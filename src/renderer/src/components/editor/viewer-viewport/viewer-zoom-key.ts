import type React from 'react'
import { IMAGE_VIEWER_ZOOM_STEP } from '@/lib/editor/view-state/image-viewer-zoom'
import type { PanZoomViewport } from './use-pan-zoom-viewport'

/** + and − zoom and 0 fits, in every viewer; true when the key was used. */
export function pressViewerZoomKey(
  event: Pick<React.KeyboardEvent, 'key' | 'altKey' | 'metaKey' | 'ctrlKey'>,
  panZoom: Pick<PanZoomViewport, 'zoomBy' | 'fit' | 'canZoomIn' | 'canZoomOut'>
): boolean {
  if (event.altKey || event.metaKey || event.ctrlKey) {
    return false
  }
  if ((event.key === '+' || event.key === '=') && panZoom.canZoomIn) {
    panZoom.zoomBy(IMAGE_VIEWER_ZOOM_STEP)
    return true
  }
  if (event.key === '-' && panZoom.canZoomOut) {
    panZoom.zoomBy(1 / IMAGE_VIEWER_ZOOM_STEP)
    return true
  }
  if (event.key === '0') {
    panZoom.fit()
    return true
  }
  return false
}
