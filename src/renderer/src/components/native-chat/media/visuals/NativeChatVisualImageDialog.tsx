import { MediaViewerPosition } from '@/components/editor/document-images/MediaViewerControls'
import { PanZoomImageDialog } from '@/components/editor/document-images/PanZoomImageDialog'
import { useTranslate } from '@/i18n/use-translate'
import {
  copyableNativeChatImageSrc,
  keepPreviewOpenForChatMenu
} from '../images/native-chat-image-copy'
import { NativeChatImageDownloadButton } from '../images/NativeChatImageDownloadButton'
import { NativeChatImageUnavailable } from '../images/NativeChatImageUnavailable'
import type { NativeChatVisualOpenableImage } from './native-chat-visual-openable-images'

/** The chat's image viewer over one visual's images. */
export function NativeChatVisualImageDialog({
  images,
  index,
  onIndexChange
}: {
  images: readonly NativeChatVisualOpenableImage[]
  index: number | null
  onIndexChange: (index: number | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const image = index === null ? undefined : images[index]
  const title = image?.alt || t('auto.components.sidebar.MarkdownImageLightbox.image', 'Image')
  const step = (by: number): (() => void) | null | undefined => {
    if (index === null || images.length < 2) {
      return undefined
    }
    return images[index + by] ? () => onIndexChange(index + by) : null
  }
  const position = (index ?? 0) + 1
  const count = images.length
  return (
    <PanZoomImageDialog
      open={image !== undefined}
      onOpenChange={(open) => !open && onIndexChange(null)}
      src={image?.src}
      imageKey={String(index)}
      title={title}
      showTitle
      fallback={<NativeChatImageUnavailable />}
      data-native-chat-copy-image-src={copyableNativeChatImageSrc(image?.src)}
      onInteractOutside={keepPreviewOpenForChatMenu}
      onPrevious={step(-1)}
      onNext={step(1)}
      stepStatus={
        <MediaViewerPosition aria-hidden>
          {position} / {count}
        </MediaViewerPosition>
      }
      liveContent={
        count > 1 ? (
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {t(
              'components.native-chat.imageGallery.stepAnnouncement',
              'Image {{position}} of {{count}} in this view: {{title}}.',
              { position, count, title }
            )}
          </p>
        ) : null
      }
      toolbarActions={
        image ? (
          <NativeChatImageDownloadButton
            src={image.src}
            title={title}
            source={{ url: image.src }}
          />
        ) : null
      }
    />
  )
}
