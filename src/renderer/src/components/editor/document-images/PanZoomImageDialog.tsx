import React, { useState } from 'react'
import { useCopyConfirmation } from '@/hooks/clipboard/use-copy-confirmation'
import { Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react'
import { toast } from 'sonner'
import type { DialogContent } from '@/components/ui/dialog'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import {
  clipboardImageCopyErrorDescription,
  imageCopyFailedMessage
} from '@/lib/clipboard/images/clipboard-image-copy'
import { imageClipboardPngDataUrl } from './image-png-export'
import type { PanZoomSize } from '../../../../../shared/document-preview/pan-zoom-view'
import { PanZoomImageSurface } from './PanZoomImageSurface'
import { usePanZoomViewport } from '../viewer-viewport/use-pan-zoom-viewport'
import { useViewerZoomCommands } from '../viewer-viewport/use-viewer-zoom-commands'
import {
  MediaViewerBar,
  MediaViewerButton,
  MediaViewerDialog,
  MediaViewerZoomButtons
} from './MediaViewer'

type PanZoomImageDialogProps = Omit<
  React.ComponentProps<typeof DialogContent>,
  'children' | 'className' | 'showCloseButton' | 'onOpenAutoFocus' | 'size' | 'surface' | 'title'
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
  onKeyDown,
  busy,
  ...contentProps
}: PanZoomImageDialogProps): React.JSX.Element {
  return (
    <MediaViewerDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      busy={busy}
      {...contentProps}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        const step =
          event.key === 'ArrowLeft' ? onPrevious : event.key === 'ArrowRight' ? onNext : undefined
        if (step && !event.defaultPrevented && !event.altKey && !event.metaKey && !event.ctrlKey) {
          event.preventDefault()
          step()
        }
      }}
    >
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
        onClose={() => onOpenChange(false)}
        closeOnBackdrop={!busy}
      />
      {liveContent}
    </MediaViewerDialog>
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
      <MediaViewerBar
        title={title}
        showTitle={showTitle}
        onClose={onClose}
        closeOnBackdrop={closeOnBackdrop}
      >
        {onPrevious !== undefined || onNext !== undefined ? (
          <>
            <MediaViewerButton
              label={t('auto.components.editor.PanZoomImageDialog.previous', 'Previous image')}
              data-image-step="previous"
              disabled={!onPrevious}
              onClick={() => onPrevious?.()}
            >
              <ChevronLeft />
            </MediaViewerButton>
            <MediaViewerButton
              label={t('auto.components.editor.PanZoomImageDialog.next', 'Next image')}
              data-image-step="next"
              disabled={!onNext}
              onClick={() => onNext?.()}
            >
              <ChevronRight />
            </MediaViewerButton>
            {stepStatus}
            <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
          </>
        ) : null}
        <MediaViewerZoomButtons {...panZoom} />
        {leadingToolbarActions}
        <MediaViewerButton
          label={message ?? t('auto.components.editor.PanZoomImageDialog.copyPng', 'Copy as PNG')}
          disabled={!canCopy || !imageSrc || !content}
          onClick={() =>
            canCopy &&
            imageSrc &&
            content &&
            void copyImageAsPng(imageSrc, content, background, beginCopy())
          }
        >
          {message ? <Check className="text-status-success" /> : <Copy />}
        </MediaViewerButton>
        {canCopy && imageSrc && content ? statusRegion : null}
        {toolbarActions}
      </MediaViewerBar>
    </div>
  )
}
