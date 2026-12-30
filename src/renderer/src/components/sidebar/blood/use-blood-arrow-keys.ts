import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import type { BloodControl } from './blood-paint'
import type { BloodHandle } from './use-blood-surface'

/** Buttons beside a row's own, such as Done and New, are smaller; Tab reaches those. */
const MIN_ROW_WIDTH = 40
const PINNED_HEADING = 30
/** A row this close to the edge of its list may be cut off, or have more behind it. */
const NEAR_EDGE = 20
/** Small enough for a low list, where a longer one would take the row with the focus out of view. */
const LEAST_STEP = 20
const MOST_STEP = 60
const MOST_STEPS = 8
const FURTHER_THAN_ANY_LIST = 100_000

type Area = { top: number; bottom: number; pinned: number }

const topOf = ({ rect }: BloodControl): number => rect[1]
const bottomOf = ({ rect }: BloodControl): number => rect[1] + rect[3]

/** The two lists that scroll: the bots, down to the next header, and the threads under theirs. */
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
  const next = controls.find(({ name }) => name === names.sessions) ?? threads
  return bots && next && y > bottomOf(bots) && y < topOf(next)
    ? { top: bottomOf(bots), bottom: topOf(next) - NEAR_EDGE, pinned: 0 }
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

type Names = { bots: string; sessions: string; threads: string }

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
    let top = topOf(from)
    const area = areaAt(now, (top + bottomOf(from)) / 2, box.height, names)
    const next = (): BloodControl | undefined => {
      const stops = stopsOf(now, names).filter((stop) => stop.id !== from.id)
      return down
        ? stops.find((stop) => topOf(stop) > Math.max(top, area ? area.top - 1 : top))
        : stops.findLast((stop) => topOf(stop) < Math.min(top, area ? area.bottom : top))
    }
    let to = next()
    const entered = !area && to && areaAt(now, (topOf(to) + bottomOf(to)) / 2, box.height, names)
    if (entered) {
      // Else what is scrolled out of view there would be passed by.
      const by = down ? -FURTHER_THAN_ANY_LIST : FURTHER_THAN_ANY_LIST
      now = blood.scrollRows((entered.top + entered.bottom) / 2, by)
      to = next()
    }
    if (area) {
      const free = area.bottom - area.top - area.pinned
      const step = Math.min(MOST_STEP, Math.max(LEAST_STEP, free / 2))
      const isWhole = (stop: BloodControl): boolean =>
        down
          ? topOf(stop) < area.bottom && bottomOf(stop) <= area.bottom - NEAR_EDGE
          : topOf(stop) >= area.top + area.pinned && topOf(stop) < area.bottom
      for (let steps = 1; !to || !isWhole(to); steps += 1) {
        const before = now
        now = blood.scrollRows((area.top + area.bottom) / 2, down ? step : -step)
        const moved = movedBy(before, now)
        const still = now.find((control) => control.id === from.id)
        top = still ? topOf(still) : top + moved
        to = next()
        if (moved === 0) {
          break
        }
        if (steps === MOST_STEPS) {
          to = to && areaAt(now, topOf(to) + 1, box.height, names) ? to : still
          break
        }
      }
      to = to ?? now.find((control) => control.id === from.id)
    }
    if (to && !focus(to.id)) {
      waiting.current = to.id
    }
  }
}
