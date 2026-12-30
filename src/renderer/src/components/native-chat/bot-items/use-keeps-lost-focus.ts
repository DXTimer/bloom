import { useCallback, useLayoutEffect, useRef, type FocusEvent, type RefObject } from 'react'

/** Gives a card back the focus its own control took away with it; it never takes the focus otherwise. */
export function useKeepsLostFocus(
  root: RefObject<HTMLElement | null>,
  /** Changes when the card may have dropped the focused control. */
  drawn: unknown
): (event: FocusEvent<HTMLElement>) => void {
  const focused = useRef<Element | null>(null)
  useLayoutEffect(() => {
    if (focused.current?.isConnected === false && document.activeElement === document.body) {
      root.current?.focus({ preventScroll: true })
    }
  }, [root, drawn])
  return useCallback((event) => {
    focused.current = event.target
  }, [])
}
