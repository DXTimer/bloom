import { isEditableTarget } from '@/lib/text-input/focus/editable-target'
import { inRowCardGraceArea, type Point } from './answer-card-grace'

/** On a hover card that takes answers: it waits for the pointer on its way and for who types in it. */
export const ANSWER_CARD_ATTRIBUTE = 'data-answer-card'

/** Resting this long on another row means it is that row the pointer went to. */
const RESTS_ON_ROW_MS = 400
/** In the space before the card a hand may stop a moment. */
const RESTS_BETWEEN_MS = 1200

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

/** Any row's open card, also one that takes no answers. */
const ROW_CARD = `:is([${ANSWER_CARD_ATTRIBUTE}], [data-row-hover-card])`

export function openRowCard(): HTMLElement | null {
  return document.querySelector<HTMLElement>(`${ROW_CARD}[data-state="open"]`)
}

export function isInRowCard(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(ROW_CARD) !== null
}

/** Where the pointer was when it stopped being on its way, and what it was on. */
export type CrossingEnd = {
  clientX: number
  clientY: number
  relatedTarget: EventTarget | null
  /** It stood still. */
  rested: boolean
}

/**
 * Follows the pointer from the row it left to that row's card, however slowly it goes and whatever rows
 * lie between. Null when it is not on its way there. `onEnd` runs once, before anything else hears the
 * move that ends it.
 */
export function followToRowCard(
  card: HTMLElement,
  exit: Point,
  now: Point,
  { isOverRow, onEnd }: { isOverRow: () => boolean; onEnd: (end: CrossingEnd) => void }
): (() => void) | null {
  const isOnItsWay = (pointer: Point): boolean =>
    inRowCardGraceArea(pointer, exit, card.getBoundingClientRect())
  if (!isOnItsWay(now)) {
    return null
  }
  let last = now
  let rest: ReturnType<typeof setTimeout>
  const stop = (): void => {
    clearTimeout(rest)
    document.removeEventListener('pointermove', onMove, true)
    document.removeEventListener('pointerout', onOut, true)
  }
  const end = (relatedTarget: EventTarget | null, rested = false): void => {
    stop()
    onEnd({ clientX: last.x, clientY: last.y, relatedTarget, rested })
  }
  const waitForRest = (): void => {
    clearTimeout(rest)
    rest = setTimeout(() => end(null, true), isOverRow() ? RESTS_ON_ROW_MS : RESTS_BETWEEN_MS)
  }
  const onMove = (event: PointerEvent): void => {
    last = { x: event.clientX, y: event.clientY }
    if (isOnItsWay(last)) {
      waitForRest()
    } else {
      end(event.target)
    }
  }
  // React tells the card of the pointer already as the pointer leaves what is before it.
  const onOut = (event: PointerEvent): void => {
    if (isInRowCard(event.relatedTarget)) {
      last = { x: event.clientX, y: event.clientY }
      end(event.relatedTarget)
    }
  }
  waitForRest()
  document.addEventListener('pointerout', onOut, { capture: true, passive: true })
  document.addEventListener('pointermove', onMove, { capture: true, passive: true })
  return stop
}
