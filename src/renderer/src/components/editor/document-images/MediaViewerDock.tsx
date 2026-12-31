import { useRef } from 'react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { MediaViewerName } from './MediaViewerName'
import {
  MEDIA_VIEWER_DOCK_BELOW_PICTURE,
  MEDIA_VIEWER_DOCK_BELOW_UNNAMED_PICTURE,
  mediaViewerNameTop
} from './media-viewer-layout'

/** The viewer's buttons in one floating bar under the picture, with the picture's name between. It
 *  keeps to the window's bottom edge when the picture reaches there. */
export function MediaViewerDock({
  name,
  label,
  pictureBottom,
  stageHeight,
  heldTop,
  onHoldTop,
  followsPicture = true,
  hasNotice = false,
  above,
  below,
  over,
  children
}: {
  /** Null for a picture without one. */
  name: string | null
  label: string
  /** The picture's bottom edge on the stage; null while none is shown. */
  pictureBottom: number | null
  stageHeight: number | null
  /** Where the bar stays while the pointer uses it, so a step or a zoom never moves its buttons. */
  heldTop: number | null
  onHoldTop?: (top: number | null) => void
  followsPicture?: boolean
  hasNotice?: boolean
  /** Rows over the bar. */
  above?: React.ReactNode
  /** The line under the bar. */
  below?: React.ReactNode
  /** Stands on the bar's top edge, over the picture. */
  over?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const group = useRef<HTMLDivElement>(null)
  const gap =
    name === null ? MEDIA_VIEWER_DOCK_BELOW_UNNAMED_PICTURE : MEDIA_VIEWER_DOCK_BELOW_PICTURE
  const wantedTop = followsPicture
    ? (heldTop ?? (pictureBottom !== null ? Math.round(pictureBottom + gap) : null))
    : null
  const top = wantedTop === null ? null : Math.max(48, wantedTop)
  const nameTop =
    name !== null && pictureBottom !== null && stageHeight !== null
      ? mediaViewerNameTop({
          pictureBottom,
          stageHeight,
          heldDockTop: followsPicture ? heldTop : null,
          hasNotice
        })
      : null
  const holdPlace = (): void => {
    const bar = group.current
    if (heldTop === null && followsPicture && bar) {
      // Its place on the stage: before the picture is in, the column around it is at the bottom.
      onHoldTop?.((bar.parentElement?.offsetTop ?? 0) + bar.offsetTop)
    }
  }
  return (
    // A viewer can open outside the app's tooltip provider.
    <TooltipProvider>
      {name !== null && nameTop !== null ? (
        <div
          className="pointer-events-none absolute inset-x-3 z-20 flex justify-center"
          style={{ top: nameTop }}
        >
          <MediaViewerName name={name} />
        </div>
      ) : null}
      <div
        // A note's box is placed clear of what is in here.
        data-media-viewer-dock=""
        className={cn(
          'pointer-events-none absolute left-1/2 z-20 flex w-full max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col items-center gap-1.5',
          top !== null && 'top-0',
          below ? 'bottom-1.5' : 'bottom-4'
        )}
      >
        {top !== null ? (
          // Holds the dock at its place under the picture (less the row gap), and gives way only when
          // the dock and whatever status is under it, however many rows, would not fit below.
          <div aria-hidden className="min-h-0" style={{ flex: `0 1 ${top - 6}px` }} />
        ) : null}
        {above}
        <div
          ref={group}
          role="group"
          aria-label={label}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') {
              holdPlace()
            }
          }}
          onPointerDown={holdPlace}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') {
              onHoldTop?.(null)
            }
          }}
          className="pointer-events-auto relative flex items-center gap-1 rounded-xl border border-media-surface-border bg-media-surface p-1 shadow-floating backdrop-blur-md max-[380px]:gap-0"
        >
          {children}
          {over}
        </div>
        {below}
      </div>
    </TooltipProvider>
  )
}
