import React, { useRef, useState } from 'react'
import { useComposedRefs } from 'radix-ui/internal'
import { useCopyConfirmation } from '@/hooks/clipboard/use-copy-confirmation'
import { Check, ChevronLeft, ChevronRight, Copy, Maximize, X, ZoomIn, ZoomOut } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import {
  clipboardImageCopyErrorDescription,
  imageCopyFailedMessage
} from '@/lib/clipboard/images/clipboard-image-copy'
import { IMAGE_VIEWER_ZOOM_STEP } from '@/lib/editor/view-state/image-viewer-zoom'
import { imageClipboardPngDataUrl } from './image-png-export'
import type { PanZoomSize } from '../../../../../shared/document-preview/pan-zoom-view'
import { ImagePreviewTooltipContent } from '@/components/ui/ImagePreviewTooltipContent'
import { ImagePreviewEscapeContext } from '@/components/ui/image-preview-escape-context'
import { PanZoomImageSurface } from './PanZoomImageSurface'
import { usePanZoomViewport } from '../viewer-viewport/use-pan-zoom-viewport'
import { useViewerZoomCommands } from '../viewer-viewport/use-viewer-zoom-commands'
import { useImagePreviewCloseShortcut } from '../viewer-viewport/use-image-preview-close-shortcut'

type PanZoomImageDialogProps = Omit<
  React.ComponentProps<typeof DialogContent>,
  'children' | 'className' | 'showCloseButton' | 'onOpenAutoFocus' | 'size' | 'surface'
> & {
  open: boolean
  onOpenChange: (open: boolean) => void
  src: string | null | undefined
  /** For an image with no intrinsic size, like an SVG sized only by its viewBox; read on load otherwise. */
  size?: PanZoomSize | null
  title: string
  /** Shows the title under the image; otherwise only screen readers hear it. */
  showTitle?: boolean
  background?: string
  /** Shown instead of the image while it has no source or after it fails to load. */
  fallback?: React.ReactNode
  /** Shown over the image from when it has a source until it loads or fails, e.g. while a remote
   *  image downloads; the image stays mounted underneath so it can load. */
  loadingFallback?: React.ReactNode
  /** Placed immediately before Copy, for a caller whose primary action leads Copy. */
  leadingToolbarActions?: React.ReactNode
  toolbarActions?: React.ReactNode
  /** In a set of images: steps back or on, by the toolbar arrows or ← and →. Null at that end; both
   *  omitted for a lone image, which shows no arrows. */
  onPrevious?: (() => void) | null
  onNext?: (() => void) | null
  /** Identifies the image shown when its source can repeat: two equal URLs still start fitted. */
  imageKey?: string
  /** Beside the arrows, e.g. the set's position. */
  stepStatus?: React.ReactNode
  /** Stays mounted while images change, e.g. a live region that announces each step. */
  liveContent?: React.ReactNode
  canCopy?: boolean
  /** The image failed to load or decode; it shows `fallback` from then on. */
  onImageError?: () => void
  /** The shown image finished loading, e.g. to offer Copy only once it is on screen. */
  onImageLoad?: (size?: PanZoomSize) => void
}

export async function copyImageAsPng(
  src: string,
  size: PanZoomSize,
  background: string | undefined,
  onCopied: (message: string) => void = toast.success
): Promise<void> {
  try {
    await window.api.ui.writeClipboardImage(
      await imageClipboardPngDataUrl(src, size, background ?? null)
    )
    onCopied(translate('auto.components.editor.PanZoomImageDialog.copiedPng', 'Copied as PNG'))
  } catch (error) {
    toast.error(imageCopyFailedMessage(), {
      description: clipboardImageCopyErrorDescription(error)
    })
  }
}

function ToolbarButton({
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

export function PanZoomImageDialog({
  open,
  onOpenChange,
  src,
  size,
  title,
  showTitle = false,
  background,
  fallback,
  loadingFallback,
  leadingToolbarActions,
  toolbarActions,
  onPrevious,
  onNext,
  imageKey,
  stepStatus,
  liveContent,
  canCopy = true,
  onImageError,
  onImageLoad,
  onCloseAutoFocus,
  onKeyDown,
  busy,
  ref: forwardedRef,
  ...contentProps
}: PanZoomImageDialogProps): React.JSX.Element {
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
        onKeyDown={(event) => {
          onKeyDown?.(event)
          const step =
            event.key === 'ArrowLeft' ? onPrevious : event.key === 'ArrowRight' ? onNext : undefined
          if (
            step &&
            !event.defaultPrevented &&
            !event.altKey &&
            !event.metaKey &&
            !event.ctrlKey
          ) {
            event.preventDefault()
            step()
          }
        }}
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
          {/* Mount with dialog content, and again per image, so each starts fitted. */}
          <PanZoomImageCanvas
            key={imageKey ?? src ?? title}
            src={src}
            size={size}
            title={title}
            showTitle={showTitle}
            background={background}
            fallback={fallback}
            loadingFallback={loadingFallback}
            leadingToolbarActions={leadingToolbarActions}
            toolbarActions={toolbarActions}
            onPrevious={onPrevious}
            onNext={onNext}
            stepStatus={stepStatus}
            canCopy={canCopy}
            onImageError={onImageError}
            onImageLoad={onImageLoad}
            onClose={close}
            closeOnBackdrop={!busy}
          />
        </ImagePreviewEscapeContext>
        {liveContent}
      </DialogContent>
    </Dialog>
  )
}

function PanZoomImageCanvas({
  src,
  size,
  title,
  showTitle,
  background,
  fallback,
  loadingFallback,
  leadingToolbarActions,
  toolbarActions,
  onPrevious,
  onNext,
  stepStatus,
  canCopy,
  onImageError,
  onImageLoad,
  onClose,
  closeOnBackdrop
}: Pick<
  PanZoomImageDialogProps,
  | 'src'
  | 'size'
  | 'title'
  | 'showTitle'
  | 'background'
  | 'fallback'
  | 'loadingFallback'
  | 'leadingToolbarActions'
  | 'toolbarActions'
  | 'onPrevious'
  | 'onNext'
  | 'stepStatus'
  | 'canCopy'
  | 'onImageError'
  | 'onImageLoad'
> & { onClose: () => void; closeOnBackdrop: boolean }): React.JSX.Element {
  const t = useTranslate()
  const { beginCopy, message, statusRegion } = useCopyConfirmation()
  const [loaded, setLoaded] = useState<{ src: string; size: PanZoomSize } | null>(null)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  // The source whose load or error last fired: until then the image is still on its way.
  const [settledSrc, setSettledSrc] = useState<string | null>(null)
  const imageSrc = src && src !== failedSrc ? src : null
  const loading = loadingFallback !== undefined && imageSrc !== null && imageSrc !== settledSrc
  const content = size ?? (loaded && loaded.src === imageSrc ? loaded.size : null)
  // Fitted images stay clear of the native window controls.
  const panZoom = usePanZoomViewport({
    content,
    fitPadding: 48,
    actualSizeClickZoom: 2,
    zoomedDragPans: true,
    onClickOutsideContent: closeOnBackdrop ? onClose : undefined
  })
  useViewerZoomCommands(panZoom, 'popup')

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="relative min-h-0 flex-1">
        <PanZoomImageSurface
          panZoom={panZoom}
          src={imageSrc}
          alt={title}
          content={content}
          className="absolute inset-0"
          background={background}
          backdrop
          fallback={fallback}
          onLoad={(event) => {
            const { naturalWidth: width, naturalHeight: height } = event.currentTarget
            const intrinsic = width > 0 && height > 0 ? { width, height } : undefined
            if (imageSrc && intrinsic) {
              setLoaded({ src: imageSrc, size: intrinsic })
            }
            if (imageSrc) {
              setSettledSrc(imageSrc)
              onImageLoad?.(intrinsic)
            }
          }}
          onError={() => {
            setSettledSrc(imageSrc)
            setFailedSrc(imageSrc)
            onImageError?.()
          }}
        />
        {loading ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {loadingFallback}
          </div>
        ) : null}
      </div>
      {/* These dialogs can open outside the app tooltip provider. */}
      <TooltipProvider>
        {/* In the image's column, not over it: a zoomed image is cut off above this. */}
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
            {onPrevious !== undefined || onNext !== undefined ? (
              <>
                <ToolbarButton
                  label={t('auto.components.editor.PanZoomImageDialog.previous', 'Previous image')}
                  data-image-step="previous"
                  disabled={!onPrevious}
                  onClick={() => onPrevious?.()}
                >
                  <ChevronLeft />
                </ToolbarButton>
                <ToolbarButton
                  label={t('auto.components.editor.PanZoomImageDialog.next', 'Next image')}
                  data-image-step="next"
                  disabled={!onNext}
                  onClick={() => onNext?.()}
                >
                  <ChevronRight />
                </ToolbarButton>
                {stepStatus}
                <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
              </>
            ) : null}
            <ToolbarButton
              label={t('auto.components.editor.PanZoomImageDialog.zoomOut', 'Zoom out')}
              disabled={!panZoom.canZoomOut}
              onClick={() => panZoom.zoomBy(1 / IMAGE_VIEWER_ZOOM_STEP)}
            >
              <ZoomOut />
            </ToolbarButton>
            <ToolbarButton
              label={t('auto.components.editor.PanZoomImageDialog.zoomIn', 'Zoom in')}
              disabled={!panZoom.canZoomIn}
              onClick={() => panZoom.zoomBy(IMAGE_VIEWER_ZOOM_STEP)}
            >
              <ZoomIn />
            </ToolbarButton>
            <ToolbarButton
              label={t('auto.components.editor.PanZoomImageDialog.fit', 'Fit to screen')}
              disabled={panZoom.isFitted}
              onClick={panZoom.fit}
            >
              <Maximize />
            </ToolbarButton>
            {leadingToolbarActions}
            <ToolbarButton
              label={
                message ?? t('auto.components.editor.PanZoomImageDialog.copyPng', 'Copy as PNG')
              }
              disabled={!canCopy || !imageSrc || !content}
              onClick={() =>
                canCopy &&
                imageSrc &&
                content &&
                void copyImageAsPng(imageSrc, content, background, beginCopy())
              }
            >
              {message ? <Check className="text-status-success" /> : <Copy />}
            </ToolbarButton>
            {canCopy && imageSrc && content ? statusRegion : null}
            {toolbarActions}
            <ToolbarButton
              label={t('auto.components.editor.PanZoomImageDialog.close', 'Close')}
              onClick={onClose}
            >
              <X />
            </ToolbarButton>
          </div>
        </div>
      </TooltipProvider>
    </div>
  )
}
