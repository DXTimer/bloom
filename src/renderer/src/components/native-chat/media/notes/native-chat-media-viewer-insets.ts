import type { PanZoomInsets } from '../../../../../../shared/document-preview/pan-zoom-view'

/** The edges of the viewer its floating controls cover: Close at the top; the name, the dock and
 *  the notes' line at the bottom. */
export const MEDIA_VIEWER_PAN_INSETS: PanZoomInsets = { top: 30, right: 0, bottom: 80, left: 0 }

/** The name under a picture: its line, and the space above and below it. */
const NAME_ABOVE = 8
const NAME_HEIGHT = 16
const NAME_BELOW = 6
export const MEDIA_VIEWER_DOCK_BELOW_PICTURE = NAME_ABOVE + NAME_HEIGHT + NAME_BELOW

const DOCK_HEIGHT = 38
/** What stands over the window's bottom edge at most: the dock and the notes' line, or a notice. */
const NAME_FLOOR = 74
const NAME_FLOOR_WITH_NOTICE = 86

/** Where a picture's name stands, from the top of the stage; null where the picture is zoomed in
 *  too far to leave room, as nothing is drawn over it. */
export function mediaViewerNameTop({
  pictureBottom,
  stageHeight,
  heldDockTop,
  hasNotice
}: {
  pictureBottom: number
  stageHeight: number
  /** The dock's place while the pointer holds it there, whatever the size of the picture. */
  heldDockTop: number | null
  hasNotice: boolean
}): number | null {
  const top = Math.round(pictureBottom) + NAME_ABOVE
  const floor = stageHeight - (hasNotice ? NAME_FLOOR_WITH_NOTICE : NAME_FLOOR)
  if (heldDockTop !== null) {
    const dockBottom = heldDockTop + DOCK_HEIGHT
    if (top < dockBottom + NAME_BELOW && top + NAME_HEIGHT > heldDockTop) {
      return dockBottom + NAME_BELOW
    }
  }
  return top + NAME_HEIGHT <= floor ? top : null
}

/** The controls stacked under a video, from the bottom edge up, in px: the dock's margin, the dock
 *  (h-7 buttons, p-1, border), a gap, the playback bar (h-7 buttons, py-1, border), a gap, and
 *  the one-line notice row (h-6). The frame is fitted above all of them, so none is ever over the
 *  picture a capture reads. */
export const MEDIA_VIEWER_VIDEO_CHROME_BOTTOM = 16 + 38 + 6 + 38 + 6 + 24

/** A video also clears its playback bar and notice row, which sit above the dock. */
export const MEDIA_VIEWER_VIDEO_INSETS: PanZoomInsets = {
  top: 44,
  right: 0,
  bottom: MEDIA_VIEWER_VIDEO_CHROME_BOTTOM,
  left: 0
}

/** Margin kept around a fitted picture, inside the insets. */
export const MEDIA_VIEWER_FIT_PADDING = 20

/** How the viewer fits an image or a video: its padding, and the edges its controls cover. */
export function nativeChatMediaViewerFit(isVideo: boolean): {
  fitPadding: number
  insets: PanZoomInsets
} {
  return {
    fitPadding: MEDIA_VIEWER_FIT_PADDING,
    insets: isVideo ? MEDIA_VIEWER_VIDEO_INSETS : MEDIA_VIEWER_PAN_INSETS
  }
}
