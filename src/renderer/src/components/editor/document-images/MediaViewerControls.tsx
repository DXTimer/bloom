import React from 'react'
import { ChevronLeft, ChevronRight, MessageSquare, X, ZoomIn, ZoomOut } from 'lucide-react'
import { hasCustomTitleBar, hasMacTrafficLights } from '@/app-shell/chrome/app-window-chrome'
import { Button } from '@/components/ui/button'
import { ImagePreviewTooltipContent } from '@/components/ui/ImagePreviewTooltipContent'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { Tooltip, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { PanZoomViewport } from '../viewer-viewport/use-pan-zoom-viewport'

/** A quiet button of the viewer's bar, its name and key in the tooltip. */
export function MediaViewerButton({
  label,
  shortcut,
  tooltip = label,
  tooltipSide = 'top',
  absent = false,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Button> & {
  label: string
  shortcut?: string
  /** Where it says more than the name, such as why the button is off. */
  tooltip?: string
  tooltipSide?: 'top' | 'bottom'
  /** Not for this picture: unseen and out of reach, while its room stays so no button moves. */
  absent?: boolean
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="media-dock-ghost"
          size="icon-toolbar"
          aria-label={label}
          aria-keyshortcuts={shortcut}
          className={cn(absent && 'invisible', className)}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <ImagePreviewTooltipContent side={tooltipSide} sideOffset={4}>
        <span className="flex items-center gap-2">
          {tooltip}
          {shortcut ? <ShortcutKeyCombo size="compact" keys={[shortcut]} /> : null}
        </span>
      </ImagePreviewTooltipContent>
    </Tooltip>
  )
}

/** Previous, the place in the set, and next. At an end of the set that arrow is not there. */
export function MediaViewerSteps({
  previous,
  next,
  atStart,
  atEnd,
  blockedReason = null,
  children
}: {
  previous: (() => void) | null
  next: (() => void) | null
  atStart: boolean
  atEnd: boolean
  /** Why neither works right now. */
  blockedReason?: string | null
  children?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const previousLabel = t('auto.components.editor.PanZoomImageDialog.previous', 'Previous image')
  const nextLabel = t('auto.components.editor.PanZoomImageDialog.next', 'Next image')
  return (
    <>
      <MediaViewerButton
        label={previousLabel}
        tooltip={blockedReason ?? previousLabel}
        data-image-step="previous"
        absent={atStart}
        disabled={atStart}
        // Not `disabled`: a disabled button shows no tooltip, and this one says why.
        aria-disabled={!previous || undefined}
        onClick={() => previous?.()}
      >
        <ChevronLeft className="size-4" />
      </MediaViewerButton>
      {children}
      <MediaViewerButton
        label={nextLabel}
        tooltip={blockedReason ?? nextLabel}
        data-image-step="next"
        absent={atEnd}
        disabled={atEnd}
        aria-disabled={!next || undefined}
        onClick={() => next?.()}
      >
        <ChevronRight className="size-4" />
      </MediaViewerButton>
    </>
  )
}

/** The place in the set, between the arrows. */
export function MediaViewerPosition({
  children,
  ...props
}: Omit<React.ComponentProps<'span'>, 'className'>): React.JSX.Element {
  return (
    <span
      className="min-w-9 px-1 text-center text-xs whitespace-nowrap text-media-paper-foreground/85 tabular-nums"
      {...props}
    >
      {children}
    </span>
  )
}

/** Says Fit or the percentage, and switches between the whole picture and its actual size. */
export function MediaViewerZoomButton({
  panZoom
}: {
  panZoom: Pick<
    PanZoomViewport,
    'scale' | 'zoom' | 'isFitted' | 'canZoomIn' | 'zoomBy' | 'fit' | 'showActualSize'
  >
}): React.JSX.Element {
  const t = useTranslate()
  const percent = Math.round(panZoom.scale * 100)
  const canToggle = panZoom.scale > 0 && (!panZoom.isFitted || panZoom.canZoomIn)
  const toggle = (): void => {
    if (!panZoom.isFitted) {
      panZoom.fit()
    } else if (percent === 100) {
      panZoom.zoomBy(2)
    } else {
      panZoom.showActualSize()
    }
  }
  const fitLabel = t('components.native-chat.notes.fit', 'Fit')
  const zoomInLabel = t('components.native-chat.notes.zoomIn', 'Zoom in')
  const current = panZoom.isFitted ? fitLabel : `${percent}%`
  const zoomsIn = panZoom.isFitted || panZoom.zoom < 1 - 1e-3
  return (
    <MediaViewerButton
      size="toolbar"
      // WCAG 2.5.3: the accessible name includes the visible words.
      label={t('components.native-chat.notes.zoomToggleLabel', '{{current}} — {{action}}', {
        current,
        action: panZoom.isFitted ? zoomInLabel : fitLabel
      })}
      tooltip={panZoom.isFitted ? zoomInLabel : fitLabel}
      absent={!canToggle}
      onClick={toggle}
    >
      {zoomsIn ? (
        <ZoomIn aria-hidden className="size-3.5 max-[380px]:hidden" />
      ) : (
        <ZoomOut aria-hidden className="size-3.5 max-[380px]:hidden" />
      )}
      <span aria-live="polite" className="min-w-7 text-center tabular-nums">
        {current}
      </span>
    </MediaViewerButton>
  )
}

/** Starts notes on the picture. */
export function MediaViewerAnnotateButton({ onClick }: { onClick: () => void }): React.JSX.Element {
  const t = useTranslate()
  return (
    <MediaViewerButton
      label={t('components.native-chat.notes.annotate', 'Annotate')}
      shortcut="C"
      onClick={onClick}
    >
      <MessageSquare aria-hidden className="size-3.5" />
    </MediaViewerButton>
  )
}

/** The viewer's top edge: Close at the right, and before it what the viewer has to say there. */
export function MediaViewerTop({
  closeLabel,
  onClose,
  close,
  children
}: {
  closeLabel?: string
  onClose: () => void
  /** Stands in for the round Close. */
  close?: React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const isFullScreen = useAppStoreKey('isFullScreen')
  return (
    <TooltipProvider>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex h-11 items-center gap-2 pr-3">
        {hasMacTrafficLights && !isFullScreen ? (
          <div className="titlebar-traffic-light-pad" aria-hidden />
        ) : null}
        <div className="flex-1" />
        {children}
        {close ?? (
          <MediaViewerButton
            label={closeLabel ?? t('auto.components.editor.PanZoomImageDialog.close', 'Close')}
            tooltipSide="bottom"
            variant="media-tool"
            size="icon-sm"
            className="pointer-events-auto"
            onClick={onClose}
          >
            <X className="size-3.5" />
          </MediaViewerButton>
        )}
        {hasCustomTitleBar ? <div className="window-controls-titlebar-spacer" aria-hidden /> : null}
      </div>
    </TooltipProvider>
  )
}
