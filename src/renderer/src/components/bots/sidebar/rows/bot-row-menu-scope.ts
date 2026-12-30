import { createContext, useContext, type RefObject } from 'react'
import { subscribeOverlayCloses } from '@/lib/overlay-interaction/overlay-focus-ownership'
import type { Bot } from '../../../../../../shared/bot-types'
import { botDeleteAnchor, requestBotDelete } from '../../core/bot-delete-request'

/** The row a context menu belongs to, and what had the focus before the menu took it. */
export type BotRowMenuScope = { row: HTMLElement | null; opener: Element | null }

export const BotRowMenuScopeContext = createContext<RefObject<BotRowMenuScope> | null>(null)

/** For a menu item's `onSelect`: asks beside the menu's row whether these bots may go. */
export function useRequestBotRowDelete(): (event: Event, bots: readonly Bot[]) => void {
  const scope = useContext(BotRowMenuScopeContext)
  return (event, bots) => {
    const { row = null, opener = null } = scope?.current ?? {}
    const menu = event.target instanceof Element ? event.target.closest('[role="menu"]') : null
    if (!row || !menu) {
      return
    }
    const anchor = botDeleteAnchor(row)
    // The closing menu still gives the focus back, which would dismiss a popover that is already there.
    const stop = subscribeOverlayCloses((closed) => {
      if (closed === menu) {
        stop()
        requestBotDelete({ bots, anchor, opener, side: 'right' })
      }
    })
  }
}
