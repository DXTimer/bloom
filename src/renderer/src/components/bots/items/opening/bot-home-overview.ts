// The Home tab pressed while it already shows: an open item gives way to the overview, as a Connectors
// tab does with a connector's page. The overview comes back where it was scrolled.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { createListenerSet } from '#shared/collections/listener-set'

const listeners = createListenerSet()

/** Its drafts stay: a half-typed comment or answer is kept with its item, not with the open page. */
export const showBotHomeOverview = listeners.notify

/** `onShow`, null while no item is open. */
export function useShowBotHomeOverview(onShow: (() => void) | null): void {
  const show = useLatestHandler(() => onShow?.())
  useEffect(() => listeners.subscribe(show), [show])
}

// By panel, for the session: it unmounts when another tab shows.
const scrolledTo = new Map<string, number>()

// How many rows each of its groups showed: an item opened from under Show more comes back there.
const shownRows = new Map<string, number>()

/** Says how many rows `group` shows now, for `keptGroupRows` once the overview draws again. */
export function useKeptGroupRows(group: string, rows: number, enabled: boolean): void {
  useEffect(() => {
    if (enabled) {
      shownRows.set(group, rows)
    }
  }, [group, rows, enabled])
}

export function keptGroupRows(group: string): number {
  return shownRows.get(group) ?? 0
}

export function useBotHomeOverviewScroll(
  key: string,
  itemOpen: boolean,
  scroller: RefObject<HTMLElement | null>
): void {
  const wasOpen = useRef(itemOpen)
  useLayoutEffect(() => {
    const returns = wasOpen.current && !itemOpen
    wasOpen.current = itemOpen
    const element = scroller.current
    if (itemOpen || !element) {
      return
    }
    let frame = 0
    const top = scrolledTo.get(key) ?? 0
    if (returns && top > 0) {
      element.scrollTo({ top, behavior: 'instant' })
      // Rows outside the view take their real heights a frame later.
      frame = requestAnimationFrame(() => {
        element.scrollTo({ top, behavior: 'instant' })
      })
    }
    const keep = (): void => void scrolledTo.set(key, element.scrollTop)
    element.addEventListener('scroll', keep, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      element.removeEventListener('scroll', keep)
    }
  }, [key, itemOpen, scroller])
}
