import { useEffect, useRef } from 'react'
import type { BloodControl } from './blood-paint'

const FURTHER_THAN_ANY_LIST = 100_000

type ScrollRows = (y: number, by: number) => void

/** Scrolls the list that starts at `top` until what lies `above` a row is gone. */
export function scrollToRow(scrollRows: ScrollRows, top: number, above: number): void {
  scrollRows(top + 20, -FURTHER_THAN_ANY_LIST)
  scrollRows(top + 20, above)
}

/** Scrolls Blood's list to a bot picked from the search results, or one whose name is to be changed. */
export function useBotInView(args: {
  pick: { entryId: string } | null
  /** Only while its row is out of view. */
  renaming: { at: number } | null
  controls: readonly BloodControl[]
  /** Where the list starts; undefined while the search is over it. */
  top: number | undefined
  arranged: readonly { id: string }[]
  /** The height of all rows before this one. */
  above: (at: number) => number
  scrollRows: ScrollRows
  buttonOf: (control: BloodControl) => HTMLElement | null
}): void {
  const picked = useRef(args.pick)
  const scrolledFor = useRef<object | null>(null)
  const done = useRef<object | null>(null)
  useEffect(() => {
    const { pick, renaming, controls, top, arranged, above, scrollRows, buttonOf } = args
    // The bot that opens may take the focus at once, which ends the request; it still comes into view.
    picked.current = pick ?? picked.current
    const wanted = done.current === picked.current ? null : picked.current
    const asked = wanted ?? renaming
    const drawn = controls.filter(({ row }) => row?.kind === 'bot')
    if (!asked || done.current === asked || top === undefined || drawn.length === 0) {
      return
    }
    const at = wanted ? arranged.findIndex(({ id }) => id === wanted.entryId) : (renaming?.at ?? -1)
    const there = drawn.find(({ row }) => row?.at === at)
    if (at === -1) {
      // In a folded folder, which may still be opening; once the request is over that is no reason to scroll.
      if (!pick) {
        done.current = asked
      }
      return
    }
    if (!there) {
      if (scrolledFor.current !== asked) {
        scrolledFor.current = asked
        scrollToRow(scrollRows, top, above(at))
      }
      return
    }
    done.current = asked
    if (pick && document.activeElement === document.body) {
      buttonOf(there)?.focus()
    }
  })
}
