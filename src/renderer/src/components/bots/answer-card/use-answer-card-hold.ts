import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent
} from 'react'
import { ANSWER_CARD_ATTRIBUTE, answerCardHasFocus, noteAnswerCardKeys } from './answer-card'

const STOPS = 'button:not(:disabled), textarea:not(:disabled), input:not(:disabled), a[href]'

/** The browser reports a move, too, when something else comes under a pointer at rest. */
function isStill(
  at: { x: number; y: number } | null,
  { clientX, clientY }: { clientX: number; clientY: number }
): boolean {
  return at !== null && Math.hypot(clientX - at.x, clientY - at.y) < 4
}

/** Keeps a hover card open while someone types in it or walks through it, also once the pointer left. */
export function useAnswerCardHold(onOpenChange: (open: boolean) => void) {
  const card = useRef<HTMLDivElement | null>(null)
  /** Where the focus came from, which gets it back. */
  const cameFrom = useRef<HTMLElement | null>(null)
  const stopWaiting = useRef<(() => void) | null>(null)
  /** Where it was pressed, until the pointer really moves on: an answer makes the card smaller. */
  const pressedAt = useRef<{ x: number; y: number } | null>(null)
  const stopWatching = useRef<(() => void) | null>(null)

  const settle = useCallback(
    (open: boolean) => {
      stopWaiting.current?.()
      stopWaiting.current = null
      onOpenChange(open)
    },
    [onOpenChange]
  )
  useEffect(
    () => () => {
      stopWaiting.current?.()
      stopWatching.current?.()
    },
    []
  )

  const change = useCallback(
    (open: boolean): void => {
      const node = card.current
      if (open || !node || !(pressedAt.current || answerCardHasFocus(node))) {
        settle(open)
        return
      }
      if (stopWaiting.current) {
        return
      }
      // An answered question takes its field, and the focus, with it without a blur.
      const onMove = (event: globalThis.PointerEvent): void => {
        if (
          isStill(pressedAt.current, event) ||
          (event.target instanceof Node && node.contains(event.target))
        ) {
          return
        }
        pressedAt.current = null
        if (!answerCardHasFocus(node)) {
          settle(false)
        }
      }
      document.addEventListener('pointermove', onMove, { passive: true })
      stopWaiting.current = () => document.removeEventListener('pointermove', onMove)
    },
    [settle]
  )

  const unwatch = useCallback((): void => {
    stopWatching.current?.()
    stopWatching.current = null
  }, [])
  /** An answered option goes from under the pointer, and the browser then never says it left the card. */
  const watch = useCallback(
    (node: HTMLElement): void => {
      unwatch()
      const onMove = (event: globalThis.PointerEvent): void => {
        if (isStill(pressedAt.current, event)) {
          return
        }
        pressedAt.current = null
        if (!(event.target instanceof Node && node.contains(event.target))) {
          unwatch()
          change(false)
        }
      }
      document.addEventListener('pointermove', onMove, { passive: true })
      stopWatching.current = () => document.removeEventListener('pointermove', onMove)
    },
    [change, unwatch]
  )

  const giveBack = useCallback((): void => {
    const { current } = cameFrom
    if (current?.isConnected) {
      current.focus({ preventScroll: true })
    }
  }, [])

  const content = useMemo(
    () => ({
      [ANSWER_CARD_ATTRIBUTE]: '',
      ref: card,
      tabIndex: -1,
      onFocus: (event: FocusEvent<HTMLElement>): void => {
        const from = event.relatedTarget
        if (from instanceof HTMLElement && !event.currentTarget.contains(from)) {
          cameFrom.current = from
        }
      },
      onBlur: (event: FocusEvent<HTMLElement>): void => {
        const { currentTarget: node, relatedTarget: to } = event
        // Another window in front keeps it, and so does the row it belongs to.
        if (
          (to instanceof Node && (node.contains(to) || to === cameFrom.current)) ||
          !document.hasFocus() ||
          !event.target.isConnected ||
          node.matches(':hover')
        ) {
          return
        }
        settle(false)
      },
      onEscapeKeyDown: (event: globalThis.KeyboardEvent): void => {
        event.preventDefault()
        const { activeElement } = document
        // An answered question took the focus with it.
        if (activeElement === document.body || card.current?.contains(activeElement)) {
          giveBack()
        }
        settle(false)
      },
      onPointerEnter: (event: PointerEvent<HTMLElement>): void => watch(event.currentTarget),
      onPointerLeave: (event: PointerEvent<HTMLElement>): void => {
        unwatch()
        if (!isStill(pressedAt.current, event)) {
          pressedAt.current = null
        }
      },
      onPointerDownCapture: (event: PointerEvent<HTMLElement>): void => {
        noteAnswerCardKeys(event.currentTarget, false)
        pressedAt.current = { x: event.clientX, y: event.clientY }
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>): void => {
        const node = event.currentTarget
        noteAnswerCardKeys(node, true)
        // React would pass it on to the row, which opens on Enter.
        if (!event.metaKey && !event.ctrlKey) {
          event.stopPropagation()
        }
        if (event.key !== 'Tab' || event.metaKey || event.ctrlKey || event.altKey) {
          return
        }
        // Radix takes a hover card's controls out of the tab order.
        const stops = [...node.querySelectorAll<HTMLElement>(STOPS)].filter(
          (stop) => stop.checkVisibility() && !stop.closest('[inert]')
        )
        const at =
          document.activeElement instanceof HTMLElement ? stops.indexOf(document.activeElement) : -1
        const to = event.shiftKey ? (at === -1 ? -1 : at - 1) : at + 1
        event.preventDefault()
        if (stops[to]) {
          stops[to].focus()
        } else {
          giveBack()
        }
      }
    }),
    [giveBack, settle, unwatch, watch]
  )
  return { onOpenChange: change, content }
}
