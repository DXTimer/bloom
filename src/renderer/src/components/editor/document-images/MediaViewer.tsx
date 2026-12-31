import React, { useRef } from 'react'
import { useComposedRefs } from 'radix-ui/internal'
import { Maximize, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ImagePreviewEscapeContext } from '@/components/ui/image-preview-escape-context'
import { ImagePreviewTooltipContent } from '@/components/ui/ImagePreviewTooltipContent'
import { Tooltip, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { IMAGE_VIEWER_ZOOM_STEP } from '@/lib/editor/view-state/image-viewer-zoom'
import { useImagePreviewCloseShortcut } from '../viewer-viewport/use-image-preview-close-shortcut'

export function MediaViewerButton({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <ImagePreviewTooltipContent side="top" sideOffset={4}>
        {label}
      </ImagePreviewTooltipContent>
    </Tooltip>
  )
}

/** Zoom out, zoom in and fit, for a viewer's bar. */
export function MediaViewerZoomButtons({
  canZoomIn,
  canZoomOut,
  isFitted,
  zoomBy,
  fit
}: {
  canZoomIn: boolean
  canZoomOut: boolean
  isFitted: boolean
  zoomBy: (factor: number) => void
  fit: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <MediaViewerButton
        label={t('auto.components.editor.PanZoomImageDialog.zoomOut', 'Zoom out')}
        disabled={!canZoomOut}
        onClick={() => zoomBy(1 / IMAGE_VIEWER_ZOOM_STEP)}
      >
        <ZoomOut />
      </MediaViewerButton>
      <MediaViewerButton
        label={t('auto.components.editor.PanZoomImageDialog.zoomIn', 'Zoom in')}
        disabled={!canZoomIn}
        onClick={() => zoomBy(IMAGE_VIEWER_ZOOM_STEP)}
      >
        <ZoomIn />
      </MediaViewerButton>
      <MediaViewerButton
        label={t('auto.components.editor.PanZoomImageDialog.fit', 'Fit to screen')}
        disabled={isFitted}
        onClick={fit}
      >
        <Maximize />
      </MediaViewerButton>
    </>
  )
}

/** The window-wide viewer around an image or a page: how it opens, closes and gives focus back. */
export function MediaViewerDialog({
  open,
  onOpenChange,
  title,
  children,
  busy,
  onCloseAutoFocus,
  ref: forwardedRef,
  ...contentProps
}: Omit<
  React.ComponentProps<typeof DialogContent>,
  'className' | 'showCloseButton' | 'onOpenAutoFocus' | 'size' | 'surface' | 'title'
> & {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
}): React.JSX.Element {
  const openerRef = useRef<Element | null>(null)
  const close = () => onOpenChange(false)
  const ref = useComposedRefs(useImagePreviewCloseShortcut(close, open, busy), forwardedRef)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        {...contentProps}
        ref={ref}
        busy={busy}
        showCloseButton={false}
        surface="media"
        onOpenAutoFocus={(event) => {
          // Dialogs without triggers need an explicit opener for focus restoration.
          openerRef.current = document.activeElement
          // Toolbar focus opens a tooltip that would consume the first Escape.
          if (event.currentTarget instanceof HTMLElement) {
            event.preventDefault()
            event.currentTarget.focus()
          }
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event)
          if (event.defaultPrevented) {
            return
          }
          event.preventDefault()
          const opener = openerRef.current
          // Do not reclaim focus from a replacement modal.
          if (
            opener instanceof HTMLElement &&
            opener.isConnected &&
            useAppStore.getState().activeModal === 'none'
          ) {
            opener.focus({ preventScroll: true })
          }
        }}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <ImagePreviewEscapeContext value={busy ? null : close}>
          {children}
        </ImagePreviewEscapeContext>
      </DialogContent>
    </Dialog>
  )
}

/** Name and buttons in the viewer's column, not over what it shows. */
export function MediaViewerBar({
  title,
  showTitle,
  onClose,
  closeOnBackdrop = true,
  children
}: {
  title: string
  showTitle?: boolean
  onClose: () => void
  closeOnBackdrop?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    // A viewer can open outside the app tooltip provider.
    <TooltipProvider>
      <div
        className="flex shrink-0 flex-col items-center gap-2 px-3 pt-2 pb-4"
        onClick={(event) => {
          if (closeOnBackdrop && event.target === event.currentTarget) {
            onClose()
          }
        }}
      >
        {showTitle ? (
          <span
            aria-hidden
            title={title}
            className="max-w-[min(100%,40rem)] truncate rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground shadow-xs"
          >
            {title}
          </span>
        ) : null}
        <div className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md border border-border bg-background p-0.5 shadow-xs">
          {children}
          <MediaViewerButton
            label={t('auto.components.editor.PanZoomImageDialog.close', 'Close')}
            onClick={onClose}
          >
            <X />
          </MediaViewerButton>
        </div>
      </div>
    </TooltipProvider>
  )
}
