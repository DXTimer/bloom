import { createContext, useContext } from 'react'

/** The question stands away from its item's comment box (the card in chat), so its own Other… field
 *  takes every answer in the owner's words. */
export const BotItemInlineAnswerContext = createContext(false)

export function useBotItemInlineAnswer(): boolean {
  return useContext(BotItemInlineAnswerContext)
}
