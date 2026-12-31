import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  MediaViewerBar,
  MediaViewerDialog,
  MediaViewerZoomButtons
} from '@/components/editor/document-images/MediaViewer'
import { useViewerZoomCommands } from '@/components/editor/viewer-viewport/use-viewer-zoom-commands'
import type { NativeChatVisualDocument } from './native-chat-visual-read-client'
import { NativeChatVisualFrame } from './NativeChatVisualFrame'

/** Room around the page, clear of the window's own controls. */
const MARGIN = 48
/** A page laid out narrower than this was only squeezed by the window. */
const MIN_PAGE_WIDTH = 520
const MIN_ZOOM = 0.25
const MAX_FIT = 3
const MAX_ZOOM = 6

type PageDialogProps = {
  document: NativeChatVisualDocument
  title: string
  /** The width it has in the chat, so it looks the same here, only larger. */
  width: number
  onClose: () => void
}

function PageCanvas({ document: page, title, width, onClose }: PageDialogProps): React.JSX.Element {
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const [fitted, setFitted] = useState<number | null>(null)
  const [chosen, setChosen] = useState<number | null>(null)
  const pageWidth = Math.max(width, MIN_PAGE_WIDTH)
  const zoom = chosen ?? fitted ?? 1
  const shownZoom = useRef(zoom)
  useLayoutEffect(() => {
    shownZoom.current = zoom
    if (!canvas || !card.current) {
      return
    }
    const box = card.current
    const fit = (): void => {
      const across = (canvas.clientWidth - 2 * MARGIN) / pageWidth
      const down =
        (canvas.clientHeight - 2 * MARGIN) /
        (box.getBoundingClientRect().height / shownZoom.current)
      // A long page keeps the size it can be read at, and scrolls.
      setFitted(Math.max(MIN_ZOOM, Math.min(across, MAX_FIT, Math.max(down, 1))))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(canvas)
    observer.observe(box)
    return () => observer.disconnect()
  }, [canvas, pageWidth, zoom])
  const zoomBy = useCallback((factor: number): void => {
    setChosen(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, shownZoom.current * factor)))
  }, [])
  const fit = useCallback((): void => setChosen(null), [])
  useViewerZoomCommands({ canvas, zoomBy, fit }, 'popup')
  const closeBeside = (event: React.MouseEvent): void => {
    if (event.target === event.currentTarget) {
      onClose()
    }
  }
  return (
    <div className="absolute inset-0 flex flex-col">
      <div
        ref={setCanvas}
        data-native-chat-visual-page=""
        className="min-h-0 flex-1 overflow-auto scrollbar-sleek"
      >
        <div
          className="flex min-h-full w-max min-w-full items-center justify-center"
          style={{ padding: MARGIN }}
          onClick={closeBeside}
        >
          <div
            ref={card}
            className="shrink-0 rounded-xl bg-chat-canvas p-3"
            style={{ width: pageWidth, zoom }}
          >
            <NativeChatVisualFrame
              document={page}
              title={title}
              themeScope={card}
              onRetired={onClose}
              onEscape={onClose}
            />
          </div>
        </div>
      </div>
      <MediaViewerBar title={title} showTitle onClose={onClose}>
        <MediaViewerZoomButtons
          canZoomIn={zoom < MAX_ZOOM}
          canZoomOut={zoom > MIN_ZOOM}
          isFitted={chosen === null}
          zoomBy={zoomBy}
          fit={fit}
        />
      </MediaViewerBar>
    </div>
  )
}

/** The picture viewer over a whole page, which runs here in the same sandbox as in the chat. */
export function NativeChatVisualPageDialog({
  open,
  ...props
}: PageDialogProps & { open: boolean }): React.JSX.Element {
  return (
    <MediaViewerDialog
      open={open}
      onOpenChange={(next) => !next && props.onClose()}
      title={props.title}
    >
      <PageCanvas {...props} />
    </MediaViewerDialog>
  )
}
