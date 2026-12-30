import type { UIZoomDirection } from '../../../../shared/app-lifecycle/windows/ui-zoom-level'

export type ZoomTargetType = 'ui' | 'editor' | 'terminal' | 'chat' | 'browser'

export type ZoomLevelChangedEventDetail = {
  type: ZoomTargetType
  percent: number
  canZoomIn: boolean
  canZoomOut: boolean
  /** Steps the same surface again, wherever focus is by then. */
  zoom: (direction: UIZoomDirection) => void
}

export const ZOOM_LEVEL_CHANGED_EVENT = 'orca:zoom-level-changed'

export function dispatchZoomLevelChanged(detail: ZoomLevelChangedEventDetail): void {
  window.dispatchEvent(
    new CustomEvent<ZoomLevelChangedEventDetail>(ZOOM_LEVEL_CHANGED_EVENT, { detail })
  )
}

export function addZoomLevelChangedListener(
  listener: (detail: ZoomLevelChangedEventDetail) => void
): () => void {
  const onEvent = (event: Event): void =>
    listener((event as CustomEvent<ZoomLevelChangedEventDetail>).detail)
  window.addEventListener(ZOOM_LEVEL_CHANGED_EVENT, onEvent)
  return () => window.removeEventListener(ZOOM_LEVEL_CHANGED_EVENT, onEvent)
}
