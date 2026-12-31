import React, { useRef } from 'react'
import { useComposedRefs } from 'radix-ui/internal'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { ImagePreviewEscapeContext } from '@/components/ui/image-preview-escape-context'
import { useAppStore } from '@/store/index'
import { useImagePreviewCloseShortcut } from '../viewer-viewport/use-image-preview-close-shortcut'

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
        surface="media-canvas"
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
