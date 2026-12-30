// The item page's own question lines, answered from the chat: one click or a number key answers, Other…
// takes free text, and the send, its drafts and picks are the item's, so both places show one question.
import { useContext, useMemo, useRef } from 'react'
import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { botItemCommentDraftScope } from '@/components/bots/items/comments/bot-item-comment-draft'
import { BotItemQuestionLines } from '@/components/bots/items/questions/BotItemQuestionLines'
import {
  botItemHeldAnswersScope,
  returnBotItemHeldAnswer
} from '@/components/bots/items/questions/bot-item-held-answers'
import { BotItemInlineAnswerContext } from '@/components/bots/items/questions/bot-item-inline-answer'
import { botItemOtherDraftsScope } from '@/components/bots/items/questions/bot-item-other-drafts'
import { useBotItemAnswerSends } from '@/components/bots/items/questions/use-bot-item-answer-sends'
import { useBotItemQuestionSteps } from '@/components/bots/items/questions/use-bot-item-question-steps'
import { useBotItemOffline } from '@/components/bots/items/bot-item-offline-context'
import { insertNativeChatComposerDraftText } from '@/store/native-chat/drafts/native-chat-composer-draft-insertion'
import type { Bot } from '#shared/bot-types'
import type { BotItem, BotItemEvent } from '#shared/bots/items/bot-items'
import type { BotItemHeldAnswer } from '#shared/bots/items/bot-item-held-answers'
import type { BotItemQuestionAnswers } from '#shared/bots/items/bot-item-question-answers'
import { NativeChatMarkdownImageOwnerContext } from '../media/images/native-chat-markdown-image-owner'

export function NativeChatBotOpenQuestion({
  bot,
  item,
  events,
  eventsRead,
  questionId,
  ask,
  onOpenItem
}: {
  bot: Bot
  item: BotItem
  events: readonly BotItemEvent[]
  eventsRead: boolean
  questionId: string
  ask: BotItemQuestionAnswers
  /** Shows the item, whose comment box takes what this card can't: files, or words to edit first. */
  onOpenItem: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const offline = useBotItemOffline()
  // A bot's chat runs in its folder, so its own file context reaches what a held answer attaches.
  const runtimeContext =
    useContext(NativeChatMarkdownImageOwnerContext)?.runtimeContext ?? undefined
  const { pending } = useBotItemAnswerSends(bot, item, events, runtimeContext)
  // Gone once its answer is on the way, so a second press before that draw sends nothing.
  const answered = useRef(false)
  const send = useLatestHandler(((text, paths = [], ...rest) => {
    if (answered.current) {
      return
    }
    answered.current = true
    pending.send(text, paths, events.at(-1)?.id ?? item.lastEventId, ...rest)
  }) satisfies Parameters<typeof useBotItemQuestionSteps>[3])
  const { steps, sent, quick, answerNone, answerWaiting } = useBotItemQuestionSteps(
    bot,
    item,
    events,
    send,
    pending.shown,
    eventsRead
  )
  const boxScope = botItemCommentDraftScope(bot, item.uid)
  const actions = useMemo(() => {
    const inItemBox = (words = ''): void => {
      answerWaiting()
      if (words) {
        insertNativeChatComposerDraftText(boxScope, words)
      }
      onOpenItem()
    }
    return {
      send: quick,
      sendDisabled: offline,
      edit: inItemBox,
      type: inItemBox,
      restore: (answer: BotItemHeldAnswer, plain?: boolean) => {
        const target = plain ? answerNone : answerWaiting
        target()
        const saved = returnBotItemHeldAnswer(boxScope, answer)
        onOpenItem()
        return saved
      },
      steps,
      sent,
      otherDraftsScope: (askId: string) => botItemOtherDraftsScope(bot, item.uid, askId)
    }
  }, [quick, offline, answerNone, answerWaiting, steps, sent, boxScope, bot, item.uid, onOpenItem])
  // The message above the card is the ask's context.
  const shape = useMemo(() => ({ ...ask.shape, body: '' }), [ask.shape])
  const several = shape.decisions.length > 1
  const failed = pending.shown.filter((entry) => entry.failed && entry.intent?.askId === questionId)
  return (
    <BotItemInlineAnswerContext value>
      <BotItemQuestionLines
        shape={shape}
        askId={questionId}
        heldScope={several ? botItemHeldAnswersScope(bot, item.uid, questionId) : undefined}
        boxScope={several ? boxScope : undefined}
        waiting
        answers={ask.answers}
        byOrder={ask.byOrder}
        ended={ask.ended}
        actions={actions}
      />
      {failed.map((entry) => (
        <div key={entry.event.id} className="mt-1.5 flex items-center gap-1.5 text-xs">
          <span role="alert" className="flex min-w-0 flex-1 items-center gap-1.5">
            <CircleAlert aria-hidden className="size-3.5 shrink-0 text-destructive" />
            {t('bots.items.activity.notSent', 'Not sent.')}
          </span>
          <Button
            variant="outline"
            size="xs"
            disabled={offline}
            onClick={() => pending.retry(entry.event.id)}
          >
            {t('bots.items.activity.retry', 'Retry')}
          </Button>
          <Button variant="ghost-muted" size="xs" onClick={() => pending.discard(entry.event.id)}>
            {t('bots.items.activity.discard', 'Discard')}
          </Button>
        </div>
      ))}
    </BotItemInlineAnswerContext>
  )
}
