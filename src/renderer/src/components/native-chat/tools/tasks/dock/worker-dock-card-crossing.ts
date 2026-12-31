import { useCallback, useEffect, useRef, useState } from 'react'
import {
  followToRowCard,
  isInRowCard,
  openRowCard
} from '@/components/bots/answer-card/answer-card'

/** The pointer left a row for its card. `next` opens the card of the row it is over meanwhile. */
type Crossing = { row: object; next: { row: object; open: () => void } | null; stop: () => void }

// The rows share one pointer.
let crossing: Crossing | null = null

/** Whether the pointer is between a row of the list and that row's card, which are one zone. */
export function isCrossingToWorkerCard(): boolean {
  return crossing !== null
}

/** Keeps a row's card while the pointer heads for it over other rows, whose cards wait until it stops. */
export function useWorkerDockCardCrossing(onOpenChange: (open: boolean) => void) {
  const [row] = useState(() => ({}))
  /** Where it left: a fast move reports only where it went. */
  const lastOn = useRef<{ x: number; y: number } | null>(null)
  const end = useCallback(() => {
    if (crossing?.row === row) {
      crossing.stop()
      crossing = null
    }
  }, [row])
  useEffect(() => end, [end])
  return {
    /** The pointer is on the row. */
    on: (event: React.PointerEvent<HTMLElement>): void => {
      lastOn.current = { x: event.clientX, y: event.clientY }
      end()
    },
    /** Whether it follows the pointer now, and so decides when the card closes. */
    start: (event: React.PointerEvent<HTMLElement>, isOpen: boolean): boolean => {
      if (crossing?.next?.row === row) {
        crossing.next = null
      }
      const card = isOpen ? openRowCard() : null
      if (crossing || !card || isInRowCard(event.relatedTarget)) {
        return false
      }
      const mine: Crossing = { row, next: null, stop: () => {} }
      const stop = followToRowCard(
        card,
        lastOn.current ?? { x: event.clientX, y: event.clientY },
        { x: event.clientX, y: event.clientY },
        {
          isOverRow: () => mine.next !== null,
          onEnd: ({ relatedTarget }) => {
            crossing = null
            if (!isInRowCard(relatedTarget)) {
              onOpenChange(false)
              mine.next?.open()
            }
          }
        }
      )
      if (stop) {
        mine.stop = stop
        crossing = mine
      }
      return stop !== null
    },
    /** Whether this row's card must wait for the pointer to stop. */
    waits: (open: () => void): boolean => {
      if (!crossing || crossing.row === row) {
        return false
      }
      crossing.next = { row, open }
      return true
    }
  }
}
