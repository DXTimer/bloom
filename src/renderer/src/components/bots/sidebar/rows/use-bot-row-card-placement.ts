import { useLayoutEffect, useRef, useState } from 'react'

/** The right sidebar's panel; a row's card opens outside its left edge. */
const SIDE_PANEL = '[data-right-sidebar-panel]'
/** Between the card's right edge and the panel's left edge. */
const PANEL_GAP = 8

/** Where the open card of a row in the right column stands. */
export function useBotRowCardPlacement(open: boolean) {
  const trigger = useRef<HTMLAnchorElement | null>(null)
  const [sideOffset, setSideOffset] = useState(PANEL_GAP)
  const [maxWidth, setMaxWidth] = useState<number>()
  useLayoutEffect(() => {
    const row = trigger.current
    const panel = row?.closest(SIDE_PANEL)
    if (!open || !row) {
      return
    }
    if (!panel) {
      setSideOffset(PANEL_GAP)
      setMaxWidth(undefined)
      return
    }
    const measure = (): void => {
      const left = panel.getBoundingClientRect().left
      setSideOffset(Math.max(0, row.getBoundingClientRect().left - left) + PANEL_GAP)
      setMaxWidth(Math.max(0, left - 2 * PANEL_GAP))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    observer.observe(panel)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [open])

  return {
    trigger,
    content: {
      style: { maxWidth },
      side: 'left' as const,
      align: 'start' as const,
      sideOffset,
      collisionPadding: PANEL_GAP
    }
  }
}
