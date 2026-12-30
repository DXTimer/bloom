// What the chat's card of an item question shows: whether that ask still takes an answer, the answer it
// got, and what its agent said since. Read from the item's events, as the item page reads them.
import { useEffect, useMemo } from 'react'
import { useNow } from '@/lib/window-activity/use-now'
import type { BotRef } from '@/lib/bot-hosts'
import { useBotItemView, type BotItemViewRead } from '@/components/bots/items/use-bot-item-view'
import { botItemLastRead } from '@/components/bots/items/list/use-bot-items'
import { botNeedsYouItemsLastRead } from '@/components/bots/items/list/use-bot-needs-you-items'
import type { BotItemPendingComment } from '#shared/bots/items/bot-item-pending-comments'
import {
  isBotItemSnoozed,
  parseBotItemEventId,
  type BotItem,
  type BotItemEvent
} from '#shared/bots/items/bot-items'
import {
  botItemQuestionLine,
  botItemQuestionShape,
  type BotItemQuestionShape
} from '#shared/bots/items/bot-item-ask'
import { botItemAnswerWords } from '#shared/bots/items/bot-item-answer-lines'
import {
  botItemHostWaitingAsk,
  botItemQuestionPairing,
  botItemWaitingAsk,
  type BotItemQuestionAnswers
} from '#shared/bots/items/bot-item-question-answers'
import { botItemQuestionEvent } from '#shared/bots/items/bot-item-question-view'
import { botItemSentAnswers } from '#shared/bots/items/bot-item-sent-answers'
import { firstMarkdownPlainLine } from '#shared/markdown/markdown-plain-line'

const MINUTE_MS = 60_000

export type NativeChatBotQuestion =
  | { state: 'open'; ask: BotItemQuestionAnswers }
  | { state: 'snoozed'; until: number; now: number }
  /** Takes no answer any more. `answer`: the owner's words, null when the item recorded none. */
  | { state: 'closed'; answer: string | null; replaced: boolean; reply: string | null }

/** The item behind a chat's question, with its events back to that question. */
export function useNativeChatBotQuestionItem(
  bot: BotRef,
  uid: string,
  questionId: string
): { view: BotItemViewRead; events: readonly BotItemEvent[] } {
  const listed =
    botNeedsYouItemsLastRead(bot)?.find((item) => item.uid === uid) ??
    botItemLastRead(bot, uid) ??
    undefined
  const view = useBotItemView(bot, uid, listed)
  const { item, eventsRead, hasEarlier, earlierFailed, loadEarlier } = view
  const earliest = view.events[0]?.id
  const loaded = view.events.some((event) => event.id === questionId)
  const older = eventsRead && !loaded && hasEarlier && !earlierFailed
  useEffect(() => {
    if (older) {
      loadEarlier()
    }
  }, [older, earliest, loadEarlier])
  const events = useMemo(() => {
    const question = item?.question
    // The item holds its open question whole, so its options never wait on the event page.
    return !loaded &&
      item &&
      question?.eventId === questionId &&
      !question.partiallyAnswered &&
      botItemHostWaitingAsk(item) === questionId
      ? [botItemQuestionEvent(item, question), ...view.events]
      : view.events
  }, [loaded, item, questionId, view.events])
  return { view, events }
}

/** Per question line, the owner's words: a comment's the host has, or a send's on its way. */
function answeredLines(
  { shape, answers }: BotItemQuestionAnswers,
  sent: readonly (string | null)[] | undefined
): (string | null)[] {
  return shape.decisions.map((_, index) => {
    const answer = answers[index]
    return answer ? botItemAnswerWords(shape, index, answer.data) : (sent?.[index] ?? null)
  })
}

/** Its agent's newest comment after the answer, until it asks again; one that asks is a card of its own. */
function replySince(events: readonly BotItemEvent[], after: string): string | null {
  const from = events.findIndex((event) => event.id === after)
  if (from === -1) {
    return null
  }
  let reply: string | null = null
  for (const event of events.slice(from + 1)) {
    if (event.kind !== 'commented' || event.actor.kind !== 'bot') {
      continue
    }
    if (botItemQuestionShape(event.data).decisions.length > 0) {
      break
    }
    reply = typeof event.data.text === 'string' ? firstMarkdownPlainLine(event.data.text) : reply
  }
  return reply || null
}

/** Null until the ask's own event is read. */
export function nativeChatBotQuestion(
  item: BotItem,
  events: readonly BotItemEvent[],
  questionId: string,
  pending: readonly BotItemPendingComment[],
  now: number
): NativeChatBotQuestion | null {
  const ask = botItemQuestionPairing(item, events).questions.get(questionId)
  if (!ask) {
    return null
  }
  const lines = answeredLines(ask, botItemSentAnswers(pending).get(questionId))
  const sending = pending.filter((entry) => !entry.failed && entry.intent?.askId === questionId)
  const allTold = lines.every(
    (words, index) => words !== null || sending.some((entry) => entry.skipped?.includes(index))
  )
  // A failed send fills its lines too, but nothing has them: its question stays open with Retry.
  const told = allTold && (sending.length > 0 || ask.answers.every(Boolean))
  if (!told && botItemWaitingAsk(item, events)?.askId === questionId) {
    return isBotItemSnoozed(item, now) && item.snoozedUntil !== null
      ? { state: 'snoozed', until: item.snoozedUntil, now }
      : { state: 'open', ask }
  }
  const last = ask.answers
    .flatMap((answer) => (answer ? [answer.id] : []))
    .sort((a, b) => (parseBotItemEventId(a) ?? 0) - (parseBotItemEventId(b) ?? 0))
    .at(-1)
  return {
    state: 'closed',
    answer: lines.filter(Boolean).join(' · ') || null,
    replaced: ask.ended === 'replaced' && lines.some((words) => words === null),
    // An answer still on its way has no reply yet.
    reply: sending.length > 0 ? null : replySince(events, last ?? questionId)
  }
}

export function useNativeChatBotQuestion(
  item: BotItem | null,
  events: readonly BotItemEvent[],
  questionId: string,
  pending: readonly BotItemPendingComment[]
): NativeChatBotQuestion | null {
  const now = useNow(MINUTE_MS)
  return useMemo(
    () => (item ? nativeChatBotQuestion(item, events, questionId, pending, now) : null),
    [item, events, questionId, pending, now]
  )
}

/** An ask's questions on one line, as an answered card names them. */
export function nativeChatBotQuestionTitle(
  shape: BotItemQuestionShape | null,
  asked: string
): string {
  return shape && shape.decisions.length > 0
    ? shape.decisions.map(({ question }) => botItemQuestionLine(question)).join(' · ')
    : botItemQuestionLine(asked) || asked
}
