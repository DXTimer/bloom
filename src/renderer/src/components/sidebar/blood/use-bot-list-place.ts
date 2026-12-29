import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import type { BloodControl } from './blood-paint'

/** Where a row stands in its list, by its kind and number. */
export type BotSpots = Map<string, { top: number; height: number }>
export const spotKey = (kind: string, at: number): string => `${kind}:${at}`

/** How far Blood's bot list is scrolled, worked out from a row it shows. */
export function botListOffset(
  controls: readonly BloodControl[],
  spots: BotSpots,
  listTop: number
): number | null {
  for (const { row, rect } of controls) {
    const spot = row && spots.get(spotKey(row.kind, row.at))
    if (spot) {
      const [, y, , height] = rect
      // A row cut off by the list's top edge is only right at its lower end.
      const cut = y <= listTop + 0.5 ? Math.max(0, spot.height - height) : 0
      return Math.max(0, spot.top + cut - (y - listTop))
    }
  }
  return null
}

/** Keeps Orca's hidden bot list scrolled as Blood's is, and Blood's as Orca's code scrolls the hidden one. */
export function useBotListPlace(args: {
  list: RefObject<HTMLElement | null>
  controls: readonly BloodControl[]
  spots: RefObject<BotSpots>
  /** The list's top edge; undefined while it is not shown. */
  top: number | undefined
  /** A drag scrolls the list itself. */
  held: boolean
  scrollRows: (y: number, by: number) => void
}): { followList: () => void } {
  const { list, controls, spots, top, held } = args
  const latest = useRef(args)
  const placed = useRef({ wanted: 0, got: 0 })
  useLayoutEffect(() => {
    latest.current = args
  })
  useLayoutEffect(() => {
    const wanted = top === undefined ? null : botListOffset(controls, spots.current, top)
    if (top === undefined) {
      // Out of sight the list may lose its place.
      placed.current = { wanted: Number.NaN, got: placed.current.got }
    }
    if (held || wanted === null || wanted === placed.current.wanted || !list.current) {
      return
    }
    list.current.scrollTo({ top: wanted, behavior: 'instant' })
    placed.current = { wanted, got: list.current.scrollTop }
  }, [controls, held, list, spots, top])

  const followList = useCallback((): void => {
    const { list, controls, spots, top, scrollRows } = latest.current
    const now = top === undefined ? null : botListOffset(controls, spots.current, top)
    if (now === null || top === undefined || !list.current) {
      return
    }
    const got = list.current.scrollTop
    placed.current = { wanted: now, got }
    if (Math.abs(got - now) >= 1) {
      scrollRows(top + 20, got - now)
    }
  }, [])
  useEffect(() => {
    const element = list.current
    const onScroll = (): void => {
      if (
        element &&
        !latest.current.held &&
        Math.abs(element.scrollTop - placed.current.got) >= 1
      ) {
        followList()
      }
    }
    element?.addEventListener('scroll', onScroll)
    return () => element?.removeEventListener('scroll', onScroll)
  }, [followList, list])
  return { followList }
}
