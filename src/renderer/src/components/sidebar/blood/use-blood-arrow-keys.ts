import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import type { BloodControl } from './blood-paint'
import type { BloodHandle } from './use-blood-surface'

/** Buttons beside a row's own, such as Done and New, are smaller; Tab reaches those. */
const MIN_ROW_WIDTH = 40
const PINNED_HEADING = 30
/** A row this close to the edge of its list may be cut off, or have more behind it. */
const NEAR_EDGE = 20
const SCROLL_STEP = 60

type Area = { top: number; bottom: number; pinned: number }

const topOf = ({ rect }: BloodControl): number => rect[1]
const bottomOf = ({ rect }: BloodControl): number => rect[1] + rect[3]
const middleOf = ({ rect }: BloodControl): number => rect[1] + rect[3] / 2

/** The two lists that scroll: the bots, down to the Threads header, and the threads under it. */
function areaAt(
  controls: readonly BloodControl[],
  y: number,
  height: number,
  names: Names
): Area | null {
  const bots = controls.find(({ name }) => name === names.bots)
  const threads = controls.find(({ name }) => name === names.threads)
  if (threads && y > bottomOf(threads)) {
    return { top: bottomOf(threads), bottom: height, pinned: PINNED_HEADING }
  }
  return bots && threads && y > bottomOf(bots) && y < topOf(threads)
    ? { top: bottomOf(bots), bottom: topOf(threads) - NEAR_EDGE, pinned: 0 }
    : null
}

/** The rows from top to bottom, without what a pinned heading covers. */
function stopsOf(controls: readonly BloodControl[], names: Names): BloodControl[] {
  const threads = controls.find(({ name }) => name === names.threads)
  const start = threads ? bottomOf(threads) : Infinity
  const pin = controls.findLast(
    (control) => control.row?.kind === 'project' && Math.abs(topOf(control) - start) < 2
  )
  return controls
    .filter(
      (control) =>
        control.rect[2] > MIN_ROW_WIDTH &&
        (control === pin ||
          !pin ||
          topOf(control) < start - 2 ||
          topOf(control) >= bottomOf(pin) - 2)
    )
    .toSorted((a, b) => topOf(a) - topOf(b))
}

/** How far a scroll moved the rows; one that is cut off at an edge moves less than the rest. */
function movedBy(before: readonly BloodControl[], after: readonly BloodControl[]): number {
  const tops = new Map(before.map((control) => [control.id, topOf(control)]))
  return after.reduce((most, control) => {
    const moved = topOf(control) - (tops.get(control.id) ?? topOf(control))
    return Math.abs(moved) > Math.abs(most) ? moved : most
  }, 0)
}

type Names = { bots: string; threads: string }

/** Up and Down step through the sidebar's rows; Enter is the focused button's own. */
export function useBloodArrowKeys(args: {
  mirror: HTMLElement | null
  controls: readonly BloodControl[]
  handle: RefObject<BloodHandle | null>
  names: Names
}): (event: KeyboardEvent) => void {
  const { mirror, controls, handle, names } = args
  /** The row to focus once the page has its button. */
  const waiting = useRef<string | null>(null)
  const focus = useCallback(
    (id: string): boolean => {
      const button = mirror?.querySelector<HTMLElement>(`[data-blood-control="${id}"]`)
      button?.focus()
      return button !== null && button !== undefined
    },
    [mirror]
  )
  useLayoutEffect(() => {
    if (waiting.current) {
      focus(waiting.current)
      waiting.current = null
    }
  }, [controls, focus])

  return (event) => {
    const blood = handle.current
    const down = event.key === 'ArrowDown'
    if (
      !blood ||
      !mirror ||
      event.defaultPrevented ||
      (!down && event.key !== 'ArrowUp') ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !(event.target instanceof HTMLElement)
    ) {
      return
    }
    const id = waiting.current ?? event.target.dataset.bloodControl
    const box = mirror.getBoundingClientRect()
    let now = blood.controls()
    const from = now.find((control) => control.id === id)
    if (!from) {
      return
    }
    event.preventDefault()
    let y = middleOf(from)
    const next = (): BloodControl | undefined => {
      const stops = stopsOf(now, names)
      return stops[stops.findLastIndex((stop) => topOf(stop) <= y) + (down ? 1 : -1)]
    }
    const area = areaAt(now, y, box.height, names)
    const near = next()
    const atEdge =
      !near ||
      (down
        ? area && bottomOf(near) > area.bottom - NEAR_EDGE
        : area && topOf(near) < area.top + area.pinned + NEAR_EDGE)
    if (area && atEdge) {
      const before = now
      now = blood.scrollRows((area.top + area.bottom) / 2, down ? SCROLL_STEP : -SCROLL_STEP)
      y += movedBy(before, now)
    }
    const to = next()
    if (to && !focus(to.id)) {
      waiting.current = to.id
    }
  }
}
