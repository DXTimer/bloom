import { useLayoutEffect } from 'react'
import type { BotFactsBook, ListFacts } from './bot-facts'

/** Says which lines stand under a row, and where. */
export function useSaidList(book: BotFactsBook, id: string, facts: ListFacts): void {
  useLayoutEffect(() => book.say('list', id, facts))
  useLayoutEffect(() => () => book.forget('list', id), [book, id])
}
