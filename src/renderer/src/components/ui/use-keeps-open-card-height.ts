import { useCallback } from 'react'

/** On a part whose live words change, so what stands under it does not move up either. */
export const KEEPS_HEIGHT_ATTRIBUTE = 'data-keeps-height'

/** An answer or a press may change what the card says: it fits that before it keeps its height again. */
const FITS_FOR_MS = 1_500

/** Live words can get shorter. An open card then keeps its height, or it would shrink away from the
 *  pointer on it, or on its way to it, and close. */
export function useKeepsOpenCardHeight(active: boolean): (node: HTMLElement | null) => void {
  return useCallback(
    (node) => {
      if (!node || !active) {
        return
      }
      const observer = new ResizeObserver((entries) => {
        for (const { target } of entries) {
          if (target instanceof HTMLElement) {
            target.style.minHeight = `${target.offsetHeight}px`
          }
        }
      })
      const seen = new Set<HTMLElement>()
      const keep = (): void => {
        const parts = [...node.querySelectorAll<HTMLElement>(`[${KEEPS_HEIGHT_ATTRIBUTE}]`), node]
        for (const part of parts) {
          if (!seen.has(part)) {
            seen.add(part)
            observer.observe(part)
          }
        }
      }
      let timer: ReturnType<typeof setTimeout> | undefined
      const fit = (): void => {
        observer.disconnect()
        seen.forEach((part) => part.style.removeProperty('min-height'))
        seen.clear()
        clearTimeout(timer)
        timer = setTimeout(keep, FITS_FOR_MS)
      }
      const onKeyDown = (event: KeyboardEvent): void => {
        if (event.key === 'Enter') {
          fit()
        }
      }
      keep()
      // Its content loads after the card, and a new part may come with it.
      node.addEventListener('pointerenter', keep)
      node.addEventListener('click', fit)
      node.addEventListener('keydown', onKeyDown)
      return () => {
        clearTimeout(timer)
        observer.disconnect()
        node.removeEventListener('pointerenter', keep)
        node.removeEventListener('click', fit)
        node.removeEventListener('keydown', onKeyDown)
      }
    },
    [active]
  )
}
