import { isEditableTarget } from '@/lib/text-input/focus/editable-target'
import { inRowCardGraceArea, type Point } from '../sidebar/rows/bot-row-card-grace'

/** On a hover card that takes answers: it waits for the pointer on its way and for who types in it. */
export const ANSWER_CARD_ATTRIBUTE = 'data-answer-card'

/** Resting this long between the row and its card means the pointer is not on its way. */
const ON_ITS_WAY_MS = 300

export function openAnswerCard(): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${ANSWER_CARD_ATTRIBUTE}][data-state="open"]`)
}

export function isInAnswerCard(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(`[${ANSWER_CARD_ATTRIBUTE}]`) !== null
}

/** On a card its reader walks through by keyboard. */
const BY_KEYS = 'data-answer-card-keys'

export function noteAnswerCardKeys(card: HTMLElement, byKeys: boolean): void {
  card.toggleAttribute(BY_KEYS, byKeys)
}

/** Someone types in it or walks through it by keyboard. A click's focus, or one an answered question
 *  leaves behind, holds nothing; `:focus-visible` cannot tell, as it follows the last key anywhere. */
export function answerCardHasFocus(card: HTMLElement): boolean {
  const { activeElement: active } = document
  if (!active || !card.contains(active)) {
    return false
  }
  return (
    isEditableTarget(active) ||
    (card.hasAttribute(BY_KEYS) && !active.matches('[data-bot-question-state="closed"]'))
  )
}

/** Moves the focus from a row into its open card: to its question, else to what it says. */
export function focusAnswerCard(): boolean {
  const card = openAnswerCard()
  if (!card) {
    return false
  }
  noteAnswerCardKeys(card, true)
  const content =
    card.querySelector<HTMLElement>('[data-bot-question-card]') ??
    card.querySelector<HTMLElement>('[data-worker-card]')
  ;(content ?? card).focus({ preventScroll: true })
  return true
}

/**
 * Follows the pointer from the row it left to that row's card. Null when it is not on its way there.
 * `onEnd` runs once, before anything else hears the move that ends it; `rested`: by standing still.
 */
export function followToAnswerCard(
  card: HTMLElement,
  exit: Point,
  now: Point,
  onEnd: (rested: boolean) => void
): (() => void) | null {
  const isOnItsWay = (pointer: Point): boolean =>
    inRowCardGraceArea(pointer, exit, card.getBoundingClientRect())
  if (!isOnItsWay(now)) {
    return null
  }
  const stop = (): void => {
    clearTimeout(rest)
    document.removeEventListener('pointermove', onMove, true)
    document.removeEventListener('pointerout', onOut, true)
  }
  const end = (rested: boolean): void => {
    stop()
    onEnd(rested)
  }
  const onMove = (event: PointerEvent): void => {
    clearTimeout(rest)
    if (!isOnItsWay({ x: event.clientX, y: event.clientY })) {
      end(false)
      return
    }
    rest = setTimeout(() => end(true), ON_ITS_WAY_MS)
  }
  // React tells the card of the pointer already as the pointer leaves what is before it.
  const onOut = (event: PointerEvent): void => {
    if (isInAnswerCard(event.relatedTarget)) {
      end(false)
    }
  }
  let rest = setTimeout(() => end(true), ON_ITS_WAY_MS)
  document.addEventListener('pointerout', onOut, { capture: true, passive: true })
  document.addEventListener('pointermove', onMove, { capture: true, passive: true })
  return stop
}
