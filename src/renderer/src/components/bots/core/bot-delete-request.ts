// What the delete popover asks about. Held outside React: the row or menu that asks can unmount before the answer.
import { createListenerSet } from '../../../../../shared/collections/listener-set'
import type { Bot } from '../../../../../shared/bot-types'

export type BotDeleteAnchor = {
  element: HTMLElement
  getBoundingClientRect: () => DOMRect
}

export type BotDeleteRequest = {
  bots: readonly Bot[]
  anchor: BotDeleteAnchor
  side: 'right' | 'top'
  /** Had the focus before; it goes back there when the popover closes, else to the anchor. */
  opener: Element | null
  onDeleted?: () => void
}

const listeners = createListenerSet()
let current: { id: number; request: BotDeleteRequest } | null = null

export const subscribeBotDeleteRequest = listeners.subscribe
export const readBotDeleteRequest = (): typeof current => current

/** Opens the delete popover, in place of one that is open. */
export function requestBotDelete(request: BotDeleteRequest): void {
  current = { id: (current?.id ?? 0) + 1, request }
  listeners.notify()
}

/** Follows the element, and stays where it last was once a virtual list or a delete takes it away. */
export function botDeleteAnchor(element: HTMLElement): BotDeleteAnchor {
  let last = element.getBoundingClientRect()
  return {
    element,
    getBoundingClientRect: () => {
      const now = element.getBoundingClientRect()
      if (now.width > 0) {
        last = now
      }
      return last
    }
  }
}
