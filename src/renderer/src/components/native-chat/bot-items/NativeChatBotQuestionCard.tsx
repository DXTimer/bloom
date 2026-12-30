// An item's question in the chat that asked it. Open, it takes the answer here; once answered anywhere,
// it is one line: the question, the answer, the item's status now and, under it, what its agent said since.
import { useRef } from 'react'
import { AlarmClock, Check, Minus } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { useBotHostOffline } from '@/lib/bot-host-views'
import { BotItemOfflineContext } from '@/components/bots/items/bot-item-offline-context'
import { returnBotItemCommentDraft } from '@/components/bots/items/comments/bot-item-comment-draft'
import { useBotItemPendingComments } from '@/components/bots/items/comments/use-bot-item-pending-comments'
import { BotItemStatusIcon } from '@/components/bots/items/status/BotItemStatusIcon'
import { botItemStatusName } from '@/components/bots/items/status/bot-item-status-name'
import { formatBotItemSnoozeTime } from '@/components/bots/items/status/bot-item-snooze-time'
import type { Bot } from '#shared/bot-types'
import { botItemHostWaitingAsk } from '#shared/bots/items/bot-item-question-answers'
import { botItemQuestionShape } from '#shared/bots/items/bot-item-ask'
import type { NativeChatBotAskedItem } from '#shared/native-chat/transcript/bot-chat/native-chat-bot-chat-rows'
import { NativeChatBotOpenQuestion } from './NativeChatBotOpenQuestion'
import {
  nativeChatBotQuestionTitle,
  useNativeChatBotQuestion,
  useNativeChatBotQuestionItem
} from './native-chat-bot-question'
import { useKeepsLostFocus } from './use-keeps-lost-focus'

/** On an open question's card, by its ask: what the button above the message box scrolls to. */
export const NATIVE_CHAT_BOT_QUESTION_ATTRIBUTE = 'data-bot-question-card'

const FRAME =
  'rounded-xl border border-border bg-card font-sans text-sm text-card-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring'
const LINE_BUTTON =
  'min-w-0 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function NativeChatBotQuestionCard({
  bot,
  asked,
  questionId,
  onOpenItem,
  answeredLine
}: {
  /** The bot that owns the item. */
  bot: Bot
  asked: NativeChatBotAskedItem
  questionId: string
  onOpenItem: () => void
  /** Says the answer where the whole line has no room, as on a hover card. */
  answeredLine?: (answer: string) => React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const offline = useBotHostOffline(bot.hostId)
  const { view, events } = useNativeChatBotQuestionItem(bot, asked.uid, questionId)
  const { item } = view
  const pending = useBotItemPendingComments(bot, asked.uid, events)
  const question = useNativeChatBotQuestion(item, events, questionId, pending.shown)
  const root = useRef<HTMLDivElement | null>(null)
  const open = question?.state === 'open'
  // Answering here removes the control that had focus; the card keeps it, so typing still finds the chat.
  const onFocus = useKeepsLostFocus(root, open)
  const askEvent = events.find((event) => event.id === questionId)
  const title = nativeChatBotQuestionTitle(
    askEvent ? botItemQuestionShape(askEvent.data) : null,
    asked.question
  )
  const openItem = useLatestHandler(onOpenItem)
  if (item && question?.state === 'open' && !view.deleted) {
    return (
      <div
        ref={root}
        {...{ [NATIVE_CHAT_BOT_QUESTION_ATTRIBUTE]: questionId }}
        data-bot-question-state="open"
        role="group"
        aria-label={`${botItemStatusName('needs_you', t)}: ${title}`}
        tabIndex={-1}
        onFocus={onFocus}
        className={cn(FRAME, 'px-3.5 pt-2.5 pb-2')}
      >
        <button
          type="button"
          className={cn(
            LINE_BUTTON,
            'mb-1 flex max-w-full items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground'
          )}
          title={t('components.native-chat.botQuestion.openItem', 'Open item')}
          onClick={openItem}
        >
          <BotItemStatusIcon status="needs_you" />
          <span className="shrink-0">{botItemStatusName('needs_you', t)}</span>
          <span className="min-w-0 truncate">
            · #{item.number} {item.title}
          </span>
        </button>
        <BotItemOfflineContext value={offline}>
          <NativeChatBotOpenQuestion
            bot={bot}
            item={item}
            events={events}
            eventsRead={view.eventsRead}
            questionId={questionId}
            ask={question.ask}
            onOpenItem={openItem}
          />
        </BotItemOfflineContext>
      </div>
    )
  }
  const closed = question?.state === 'closed' ? question : null
  const answer = closed?.answer ?? null
  if (answer && answeredLine) {
    return (
      <div
        ref={root}
        data-bot-question-state="closed"
        tabIndex={-1}
        className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {answeredLine(answer)}
      </div>
    )
  }
  const fact = view.deleted
    ? t('bots.items.view.deleted', 'This item was deleted.')
    : question?.state === 'snoozed'
      ? t('bots.items.snooze.until', 'Snoozed until {{when}}', {
          when: formatBotItemSnoozeTime(question.until, question.now)
        })
      : closed?.replaced
        ? t('bots.items.ask.replacedByNewer', 'Replaced by a newer question')
        : null
  const words = [answer, fact].filter(Boolean).join(' · ')
  // The host takes no second answer to a question; a correction goes to the agent as a comment, in the
  // owner's own words. While the item asks something else, a prepared one could be read as its answer.
  const change = (): void => {
    if (item && botItemHostWaitingAsk(item) === null) {
      returnBotItemCommentDraft(
        bot,
        asked.uid,
        `${t('components.native-chat.botQuestion.changeDraft', 'Change my answer to “{{question}}” to:', { question: title })} `
      )
    }
    openItem()
  }
  return (
    <div
      ref={root}
      data-bot-question-state={question?.state ?? 'reading'}
      tabIndex={-1}
      className={cn(FRAME, 'px-3 py-1.5')}
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          disabled={view.deleted}
          title={[title, words].filter(Boolean).join(': ')}
          className={cn(
            LINE_BUTTON,
            'flex flex-1 items-center gap-2 hover:[&>span]:text-foreground'
          )}
          onClick={openItem}
        >
          {question?.state === 'snoozed' ? (
            <AlarmClock aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          ) : answer ? (
            <Check aria-hidden className="size-3.5 shrink-0 text-status-success" />
          ) : question ? (
            <Minus aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          ) : null}
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {words ? `${title.replace(/[?:：？\s]+$/u, '')}: ` : title}
            {answer ? <b className="font-semibold text-foreground">{answer}</b> : null}
            {answer && fact ? ' · ' : null}
            {fact}
          </span>
          {item && question && !view.deleted ? (
            <span
              data-bot-question-item-status={item.status}
              className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
            >
              <BotItemStatusIcon status={item.status} />
              {botItemStatusName(item.status, t)}
            </span>
          ) : null}
        </button>
        {answer && !view.deleted ? (
          <button
            type="button"
            className={cn(
              LINE_BUTTON,
              'shrink-0 px-1 text-xs text-muted-foreground hover:text-foreground'
            )}
            title={t(
              'components.native-chat.botQuestion.changeHint',
              'Tell the agent on the item; it already has your answer'
            )}
            onClick={change}
          >
            {t('bots.items.ask.change', 'Change')}
          </button>
        ) : null}
      </div>
      {closed?.reply ? (
        <p title={closed.reply} className="truncate pl-5.5 text-xs text-muted-foreground">
          {t('components.native-chat.botQuestion.reply', '{{name}}: {{text}}', {
            name: bot.name,
            text: closed.reply
          })}
        </p>
      ) : null}
    </div>
  )
}
