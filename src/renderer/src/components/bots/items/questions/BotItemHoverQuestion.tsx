// An item's open question in its hover card, answered there as a worker's is in its own card.
import { useMemo } from 'react'
import { ArrowRight } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '#shared/bot-types'
import {
  botItemQuestionLine,
  type BotItemDecision,
  type BotItemQuestionShape
} from '#shared/bots/items/bot-item-ask'
import type { BotItem } from '#shared/bots/items/bot-items'
import { NATIVE_CHAT_BOT_QUESTION_ATTRIBUTE } from '../../../native-chat/bot-items/NativeChatBotQuestionCard'
import { useKeepsLostFocus } from '../../../native-chat/bot-items/use-keeps-lost-focus'
import { BotItemInlineAnswerContext } from './bot-item-inline-answer'
import { botItemOtherDraftsScope, useBotItemLineDrafts } from './bot-item-other-drafts'
import { BotItemQuickReplyRows } from './BotItemQuickReplyRows'
import { useBotItemHoverQuestion } from './use-bot-item-hover-question'

const NO_CHECKS: ReadonlySet<string> = new Set()

export function BotItemHoverQuestion({
  bot,
  item,
  question,
  onOpen,
  onClose
}: {
  bot: Bot
  item: BotItem
  question: NonNullable<BotItem['question']>
  onOpen: () => void
  onClose: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const { openStep, disabled, stepsRef, handleAnswer, handleOpen } = useBotItemHoverQuestion({
    bot,
    item,
    question,
    onOpen,
    onClose
  })
  const { decisions, eventId, gist, text } = question
  const shape = useMemo((): BotItemQuestionShape => {
    const asked = gist || botItemQuestionLine(text)
    // Asked in prose, it takes the owner's own words.
    const inWords: BotItemDecision[] = asked ? [{ question: asked, replies: [] }] : []
    return { body: gist ?? '', decisions: decisions?.length ? decisions : inWords }
  }, [decisions, gist, text])
  const { drafts, checks, setDraft, setChecks, dropLine } = useBotItemLineDrafts(
    botItemOtherDraftsScope(bot, item.uid, eventId),
    shape
  )
  const onFocus = useKeepsLostFocus(stepsRef, `${eventId}:${openStep}`)
  const total = shape.decisions.length
  const decision = shape.decisions[openStep]
  if (!decision) {
    return null
  }
  const asked = botItemQuestionLine(decision.question)
  if (question.partiallyAnswered) {
    return (
      <button
        type="button"
        className="-mx-1.5 flex w-[calc(100%+var(--spacing)*3)] flex-col gap-1.5 rounded-md px-1.5 py-1 text-left text-[13px] leading-5 text-foreground outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/50"
        onClick={handleOpen}
      >
        <span className="line-clamp-5 [overflow-wrap:anywhere]">{gist || asked}</span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {t('bots.items.card.answerInItem', 'Answer the rest in the item')}
          <ArrowRight aria-hidden className="size-3" />
        </span>
      </button>
    )
  }
  const take = (words: string, byKeys = false): boolean => {
    const taken = handleAnswer(openStep, words, byKeys)
    if (taken) {
      dropLine(openStep)
    }
    return taken
  }
  return (
    <div
      ref={stepsRef}
      {...{ [NATIVE_CHAT_BOT_QUESTION_ATTRIBUTE]: eventId }}
      role="group"
      aria-label={asked}
      aria-busy={disabled}
      tabIndex={-1}
      className="-mx-2 rounded-md px-2 py-1 text-[13px] leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      onFocus={onFocus}
    >
      <div className="mb-1 flex items-start gap-2 text-foreground">
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{asked}</span>
        {total > 1 ? (
          <span className="shrink-0 text-xs leading-5 text-muted-foreground tabular-nums">
            {openStep + 1}/{total}
          </span>
        ) : null}
      </div>
      <BotItemInlineAnswerContext value>
        <div className={cn(disabled && 'opacity-60')} inert={disabled}>
          <BotItemQuickReplyRows
            key={openStep}
            question={asked}
            quickReplies={decision.replies}
            multi={decision.multi}
            multiAction={openStep === total - 1 ? 'send' : 'next'}
            sendDisabled={disabled}
            onPick={(reply, edit) => {
              if (edit) {
                setDraft(openStep, reply.label)
              } else {
                take(reply.label, stepsRef.current?.contains(document.activeElement))
              }
            }}
            checked={checks[openStep] ?? NO_CHECKS}
            onCheckedChange={(update) => setChecks(openStep, (old) => update(old ?? NO_CHECKS))}
            other={drafts[openStep] ?? ''}
            onOtherChange={(words) => setDraft(openStep, words)}
            onOther={(words) => take(words, true)}
            onAnswerInBox={handleOpen}
          />
        </div>
      </BotItemInlineAnswerContext>
    </div>
  )
}
