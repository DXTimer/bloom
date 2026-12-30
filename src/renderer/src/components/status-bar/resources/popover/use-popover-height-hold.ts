import { useCallback, useLayoutEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

const LIST_SELECTOR = '[data-resource-list]'

/** The list's row under the pointer; the empty rest of a list and its loading line hold nothing. */
function isOnRow(event: MouseEvent<HTMLElement>): boolean {
  const { target, currentTarget } = event
  if (!(target instanceof Element) || !currentTarget.contains(target)) {
    return false
  }
  const list = target.closest(LIST_SELECTOR)
  return list !== null && list !== target && !target.closest('[role="status"]')
}

// Not offsetHeight: its rounding would give the list a scrollbar for half a pixel.
const heightOf = (element: HTMLElement): number =>
  Number.parseFloat(getComputedStyle(element).height)

/**
 * The popover stands on the status bar, so another height moves every row. While the pointer is on a row
 * the height stays; the room follows the list again once the pointer is off it. Unfolding still grows it.
 */
export function usePopoverHeightHold(selectedTab: string) {
  const held = useRef<HTMLElement | null>(null)
  const frame = useRef(0)
  const release = useCallback((): void => {
    cancelAnimationFrame(frame.current)
    held.current?.style.removeProperty('height')
    held.current = null
  }, [])
  // A tab changed by key gets its own height, wherever the pointer rests.
  useLayoutEffect(() => release, [selectedTab, release])

  return {
    onPointerMove: (event: PointerEvent<HTMLElement>): void => {
      if (!isOnRow(event)) {
        release()
        return
      }
      const popover = event.currentTarget.closest<HTMLElement>('[data-slot="popover-content"]')
      if (popover && !held.current) {
        held.current = popover
        popover.style.height = `${heightOf(popover)}px`
      }
    },
    onPointerLeave: release,
    onClick: (): void => {
      const popover = held.current
      if (!popover) {
        return
      }
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => {
        const height = heightOf(popover)
        popover.style.removeProperty('height')
        popover.style.height = `${Math.max(height, heightOf(popover))}px`
      })
    }
  }
}
