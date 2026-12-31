import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'
import { useLatestHandler } from '@/lib/use-latest-handler'

const PEEK_OPEN_DELAY_MS = 300
// Long enough to cross the gap between the trigger and the popover.
const PEEK_CLOSE_DELAY_MS = 200

/** A status bar popover's open state. Resting on the trigger peeks; a click, or using the popover, pins it open until it is dismissed. */
export function useStatusBarPeek({
  open,
  setOpen,
  pinned,
  setPinned,
  focusContent,
  clickTakesFocus = false
}: {
  open: boolean
  setOpen: (open: boolean) => void
  pinned: boolean
  setPinned: (pinned: boolean) => void
  focusContent: () => void
  /** For a menu, whose arrow keys work after a click too. */
  clickTakesFocus?: boolean
}) {
  const openedByKeyboard = useRef(false)
  const peeked = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const cancel = (): void => window.clearTimeout(timer.current)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const peek = useLatestHandler(() => {
    if (!open) {
      openedByKeyboard.current = false
      peeked.current = true
      setPinned(false)
      setOpen(true)
    }
  })
  const endPeek = useLatestHandler(() => {
    if (open && !pinned) {
      setOpen(false)
    }
  })
  const pin = (): void => {
    cancel()
    setPinned(true)
  }
  const leave = (): void => {
    cancel()
    timer.current = window.setTimeout(endPeek, PEEK_CLOSE_DELAY_MS)
  }

  return {
    triggerProps: {
      onPointerEnter: (event: PointerEvent): void => {
        cancel()
        if (event.pointerType !== 'touch' && event.buttons === 0) {
          timer.current = window.setTimeout(peek, PEEK_OPEN_DELAY_MS)
        }
      },
      onPointerLeave: leave,
      onClick: (event: MouseEvent): void => {
        // Radix would toggle here, which closes a peek instead of pinning it.
        event.preventDefault()
        cancel()
        if (open && pinned) {
          setOpen(false)
          return
        }
        openedByKeyboard.current = event.detail === 0
        peeked.current = false
        pin()
        setOpen(true)
        if (open && (clickTakesFocus || openedByKeyboard.current)) {
          focusContent()
        }
      }
    },
    contentProps: {
      onPointerEnter: cancel,
      onPointerLeave: leave,
      onPointerDownCapture: pin,
      onKeyDownCapture: pin
    },
    /** A keyboard open moves focus in; a peek leaves it where the person was working. */
    onOpenAutoFocus: (event: Event): void => {
      if (peeked.current || !(clickTakesFocus || openedByKeyboard.current)) {
        event.preventDefault()
      }
    }
  }
}
