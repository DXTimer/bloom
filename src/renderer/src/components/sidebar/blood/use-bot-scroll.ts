import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'
import { botSidebarVirtualScrollers } from '@/components/bots/sidebar/rows/bot-sidebar-virtual-scroll'
import type { BloodControl } from './blood-paint'
import { botListOffset, spotKey, type BotSpots } from './bot-list-offset'

/** Where Blood's list of bots is, and what brings one of its rows into view, for Orca's code as well. */
export function useBotScroll({
  stand,
  shown,
  controls,
  spots,
  top,
  height,
  scrollRows
}: {
  /** Orca's code knows the list by this element. */
  stand: RefObject<HTMLElement | null>
  shown: readonly { id: string }[]
  controls: readonly BloodControl[]
  spots: RefObject<BotSpots>
  /** Undefined while the list is not there. */
  top: number | undefined
  height: number
  scrollRows: (y: number, by: number) => void
}): { offsetNow: () => number | null; showRow: (at: number) => boolean } {
  const offsetNow = useCallback(
    () => (top === undefined ? null : botListOffset(controls, spots.current, top)),
    [controls, spots, top]
  )
  /** Scrolls no further than it must; false while the list is not there. */
  const showRow = useCallback(
    (at: number): boolean => {
      const spot = spots.current.get(spotKey('bot', at))
      const offset = offsetNow()
      if (!spot || offset === null || top === undefined) {
        return false
      }
      const over = spot.top - offset
      const by = over < 0 ? over : Math.max(0, over + spot.height - height)
      if (by !== 0) {
        scrollRows(top + 20, by)
      }
      return true
    },
    [height, offsetNow, scrollRows, spots, top]
  )
  const sought = useRef<string | null>(null)
  useLayoutEffect(() => {
    const seek = (id: string): boolean => {
      const at = shown.findIndex((entry) => entry.id === id)
      sought.current = at !== -1 && !showRow(at) ? id : null
      return at !== -1
    }
    if (stand.current) {
      botSidebarVirtualScrollers.set(stand.current, seek)
    }
    if (sought.current) {
      seek(sought.current)
    }
  }, [shown, showRow, stand])
  return { offsetNow, showRow }
}
