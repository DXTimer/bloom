import { useCallback, useRef, type RefObject } from 'react'
import type { BrowserPageFeedbackBadgeHandle } from '../../assemble-chrome/feedback/browser-page-feedback-badge'
import { showBrowserPageZoom } from './browser-page-zoom'
import type { BrowserPageViewportSize } from './use-browser-page-viewport-size-feedback'

export function useBrowserPageZoomFeedback(browserPageId: string): {
  feedbackBadgeRef: RefObject<BrowserPageFeedbackBadgeHandle | null>
  showBrowserZoomFeedback: (level: number) => void
  showBrowserViewportSizeFeedback: (size: BrowserPageViewportSize) => void
  hideBrowserFeedback: () => void
} {
  const feedbackBadgeRef = useRef<BrowserPageFeedbackBadgeHandle>(null)
  const showBrowserZoomFeedback = useCallback(
    (level: number): void => {
      // Why: zoom and size share the corner, so the latest change wins instead of stacking.
      feedbackBadgeRef.current?.hide()
      showBrowserPageZoom(browserPageId, level)
    },
    [browserPageId]
  )
  const showBrowserViewportSizeFeedback = useCallback((size: BrowserPageViewportSize): void => {
    feedbackBadgeRef.current?.flash(`${size.width} × ${size.height}`)
  }, [])
  const hideBrowserFeedback = useCallback((): void => {
    feedbackBadgeRef.current?.hide()
  }, [])

  return {
    feedbackBadgeRef,
    showBrowserZoomFeedback,
    showBrowserViewportSizeFeedback,
    hideBrowserFeedback
  }
}
