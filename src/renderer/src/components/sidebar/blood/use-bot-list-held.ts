import { useLayoutEffect, useRef, useState } from 'react'
import { openRowCard } from '@/components/bots/answer-card/answer-card'
import type { BloodControl } from './blood-paint'

/** Whether the pointer or the focus is in Blood's list of bots, as `useListHold` says for Orca's own. */
export function useBotListHeld({
  mirror,
  controls,
  top,
  height
}: {
  /** Holds the buttons that stand for what Blood draws. */
  mirror: HTMLElement | null
  controls: readonly BloodControl[]
  /** Undefined while the list is not there. */
  top: number | undefined
  height: number
}): boolean {
  const [pointerIn, setPointerIn] = useState(false)
  const [focusIn, setFocusIn] = useState(false)
  const latest = useRef({ controls, top, height })
  useLayoutEffect(() => {
    latest.current = { controls, top, height }
  })
  useLayoutEffect(() => {
    const host = mirror?.parentElement
    if (!mirror || !host) {
      return undefined
    }
    let watched: HTMLElement | null = null
    // Its reader is on one of the rows still: a worker that finishes now must not fold away.
    const cardCloses = new MutationObserver(() => {
      if (watched?.dataset.state !== 'open') {
        cardCloses.disconnect()
        setPointerIn(false)
      }
    })
    const onMove = ({ clientY }: PointerEvent): void => {
      cardCloses.disconnect()
      const { top, height } = latest.current
      const y = clientY - host.getBoundingClientRect().top
      setPointerIn(top !== undefined && y >= top && y < top + height)
    }
    const onLeave = (): void => {
      cardCloses.disconnect()
      watched = openRowCard()
      if (watched) {
        cardCloses.observe(watched, { attributes: true, attributeFilter: ['data-state'] })
      } else {
        setPointerIn(false)
      }
    }
    const onFocus = ({ target }: FocusEvent): void => {
      const id = target instanceof HTMLElement ? target.dataset.bloodControl : undefined
      const kind = latest.current.controls.find((control) => control.id === id)?.row?.kind
      setFocusIn(kind === 'bot' || kind === 'line')
    }
    const onBlur = ({ relatedTarget }: FocusEvent): void => {
      if (!(relatedTarget instanceof Node && mirror.contains(relatedTarget))) {
        setFocusIn(false)
      }
    }
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerleave', onLeave)
    mirror.addEventListener('focusin', onFocus)
    mirror.addEventListener('focusout', onBlur)
    return () => {
      cardCloses.disconnect()
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerleave', onLeave)
      mirror.removeEventListener('focusin', onFocus)
      mirror.removeEventListener('focusout', onBlur)
    }
  }, [mirror])
  return pointerIn || focusIn
}
