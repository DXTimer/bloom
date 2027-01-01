import { unfoldBotFolder } from '@/components/bots/folders/bot-folder-storage'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { BloodControl } from './blood-paint'
import type { BotFactsBook } from './bot-facts'

const FURTHER_THAN_ANY_LIST = 100_000

type ScrollRows = (y: number, by: number) => void

/** Scrolls the list that starts at `top` until what lies `above` a row is gone. */
export function scrollToRow(scrollRows: ScrollRows, top: number, above: number): void {
  scrollRows(top + 20, -FURTHER_THAN_ANY_LIST)
  scrollRows(top + 20, above)
}

type BotSpot = { kind: 'bot' | 'line'; at: number }

/** The row of a bot or group, or its line under the main row of its server. */
export function findBotSpot(
  id: string,
  shown: readonly { id: string }[],
  lineKeys: readonly string[],
  book: Pick<BotFactsBook, 'actOf'>
): BotSpot | null {
  const row = shown.findIndex((each) => each.id === id)
  const line = row === -1 ? lineKeys.findIndex((key) => book.actOf(key)?.entryId === id) : -1
  return row !== -1 ? { kind: 'bot', at: row } : line !== -1 ? { kind: 'line', at: line } : null
}

/** Scrolls Blood's list to a bot picked from the search results, or one whose name is to be changed. */
export function useBotInView(args: {
  pick: { entryId: string } | null
  /** Only while its row is out of view. */
  renaming: { at: number } | null
  /** The rows and lines of bots in view. */
  drawn: readonly BloodControl[]
  /** Where the list starts; undefined while the search is over it. */
  top: number | undefined
  find: (id: string) => BotSpot | null
  /** The height of all that stands before it. */
  above: (spot: BotSpot) => number
  scrollRows: ScrollRows
  buttonOf: (control: BloodControl) => HTMLElement | null
}): void {
  const picked = useRef(args.pick)
  const scrolledFor = useRef<object | null>(null)
  const done = useRef<object | null>(null)
  useEffect(() => {
    const { pick, renaming, drawn, top, find, above, scrollRows, buttonOf } = args
    // The bot that opens may take the focus at once, which ends the request; it still comes into view.
    picked.current = pick ?? picked.current
    const wanted = done.current === picked.current ? null : picked.current
    const asked = wanted ?? renaming
    if (!asked || done.current === asked || top === undefined || drawn.length === 0) {
      return
    }
    const spot: BotSpot | null = wanted
      ? find(wanted.entryId)
      : renaming && renaming.at !== -1
        ? { kind: 'bot', at: renaming.at }
        : null
    if (!spot) {
      // In a folded folder, which may still be opening; once the request is over that is no reason to scroll.
      if (!pick) {
        done.current = asked
      }
      return
    }
    const there = drawn.find(({ row }) => row?.kind === spot.kind && row.at === spot.at)
    if (!there) {
      if (scrolledFor.current !== asked) {
        scrolledFor.current = asked
        scrollToRow(scrollRows, top, above(spot))
      }
      return
    }
    done.current = asked
    if (pick && document.activeElement === document.body) {
      buttonOf(there)?.focus()
    }
  })
}

/** Opens the folder this row is in, so that it can be shown. */
export function useUnfoldedFolder(wanted: string | undefined): void {
  useLayoutEffect(() => {
    let current = true
    if (wanted) {
      unfoldBotFolder(wanted, () => current)
    }
    return () => {
      current = false
    }
  }, [wanted])
}
