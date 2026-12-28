import { useEffect, useRef, type RefObject } from 'react'
import type { BloodControl } from './blood-paint'

const FURTHER_THAN_ANY_LIST = 100_000

/** Scrolls Blood's list to a bot picked from the search results, or one whose name is to be changed. */
export function useBotInView(args: {
  pick: { entryId: string } | null
  /** Only while its row is out of view. */
  renaming: { at: number } | null
  controls: readonly BloodControl[]
  /** Where the list starts; undefined while the search is over it. */
  top: number | undefined
  arranged: readonly { id: string }[]
  /** Orca's own rows, one child per bot, as high as Blood's. */
  holder: RefObject<HTMLElement | null>
  scrollRows: (y: number, by: number) => void
  buttonOf: (control: BloodControl) => HTMLElement | null
}): void {
  const picked = useRef(args.pick)
  const scrolledFor = useRef<object | null>(null)
  const done = useRef<object | null>(null)
  useEffect(() => {
    const { pick, renaming, controls, top, arranged, holder, scrollRows, buttonOf } = args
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
    if (!there && at !== -1) {
      if (scrolledFor.current !== asked) {
        scrolledFor.current = asked
        const above = [...(holder.current?.children ?? [])]
          .slice(0, at)
          .reduce((all, entry) => all + entry.getBoundingClientRect().height, 0)
        scrollRows(top + 20, -FURTHER_THAN_ANY_LIST)
        scrollRows(top + 20, above)
      }
      return
    }
    done.current = asked
    if (there && pick && document.activeElement === document.body) {
      buttonOf(there)?.focus()
    }
  })
}
