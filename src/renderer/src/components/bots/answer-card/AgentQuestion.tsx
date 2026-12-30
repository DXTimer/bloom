// A question an agent asks in its own chat, answered from a hover card: the item question's rows, and
// the chat's own answer, which the host takes once and only while the question is still open.
import { useMemo, useRef } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { structuredAgentSessionHostKey } from '@/runtime/native-chat/host-capabilities/structured-agent-session-host-capability'
import type { AgentJournalQuestion } from '#shared/agent-session/journal/agent-session-journal-types'
import {
  agentSessionPromptQuestions,
  type AgentSessionPromptResponse
} from '#shared/agent-session/requests/prompts/agent-session-question-answer'
import type { StructuredPromptItem } from '#shared/agent-session/view/structured-agent-session-message-projection'
import type { BotItemDecision, BotItemQuickReply } from '#shared/bots/items/bot-item-ask'
import { nativeChatQuestionOptionLabel } from '#shared/native-chat/input/questions/native-chat-question-option-label'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { NATIVE_CHAT_BOT_QUESTION_ATTRIBUTE } from '../../native-chat/bot-items/NativeChatBotQuestionCard'
import { useKeepsLostFocus } from '../../native-chat/bot-items/use-keeps-lost-focus'
import type { ChatPrompt } from '../../native-chat/prompts/use-chat-prompt'
import { botErrorMessage } from '../core/bot-presentation'
import { BotItemInlineAnswerContext } from '../items/questions/bot-item-inline-answer'
import { useBotItemLineDrafts } from '../items/questions/bot-item-other-drafts'
import { BotItemQuickReplyRows } from '../items/questions/BotItemQuickReplyRows'
import { keepAgentAnswerLines, sendAgentAnswer, useAgentAnswers } from './agent-answers'

const NO_CHECKS: ReadonlySet<string> = new Set()

/** Only what these rows can answer whole; a typed value or a pick without words needs the chat's card. */
function canAnswerHere(questions: readonly AgentJournalQuestion[]): boolean {
  return questions.every(
    ({ options, multiSelect, freeTextQuestionId, freeTextInput }) =>
      !freeTextInput && (freeTextQuestionId || (options.length > 0 && !multiSelect))
  )
}

function decisionOf({ question, options, multiSelect }: AgentJournalQuestion): BotItemDecision {
  return {
    question,
    replies: options.map(({ label, description }) => {
      const { shown, recommended } = nativeChatQuestionOptionLabel(label)
      return { label: shown, ...(description ? { detail: description } : {}), recommended }
    }),
    ...(multiSelect ? { multi: true as const } : {})
  }
}

export function agentAskKey(
  target: RuntimeClientTarget,
  sessionId: string,
  { itemId, revision }: Pick<StructuredPromptItem, 'itemId' | 'revision'>
): string {
  return JSON.stringify([structuredAgentSessionHostKey(target), sessionId, itemId, revision])
}

export function AgentAnsweredLine({ words }: { words: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      data-answer-card-answered=""
      role="status"
      className="flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground"
    >
      <Check aria-hidden className="mt-0.5 size-3 shrink-0 text-status-success" />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {t('bots.answerCard.answered', 'You answered: {{answer}}', { answer: words })}
      </span>
    </div>
  )
}

/** Something only the chat can settle, said here; a click shows it there. */
export function OpenInChat({
  text,
  code = null,
  label,
  onOpen
}: {
  text: string
  /** The command or path a permission is for. */
  code?: string | null
  label: string
  onOpen: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-answer-card-open-chat=""
      className="group/open -mx-1.5 flex w-[calc(100%+var(--spacing)*3)] flex-col gap-1.5 rounded-md px-1.5 py-1 text-left text-[13px] leading-5 text-foreground outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/50"
      onClick={onOpen}
    >
      <span className="line-clamp-5 [overflow-wrap:anywhere]">{text}</span>
      {code ? (
        <code className="line-clamp-3 rounded-sm bg-foreground/5 px-1.5 py-1 font-mono text-[11px] leading-4 [overflow-wrap:anywhere]">
          {code}
        </code>
      ) : null}
      <span className="flex items-center gap-1 text-xs text-muted-foreground group-hover/open:text-foreground">
        {label}
        <ArrowRight aria-hidden className="size-3" />
      </span>
    </button>
  )
}

export function AgentQuestion({
  target,
  sessionId,
  item,
  respond,
  onAnswered,
  onOpenChat
}: {
  target: RuntimeClientTarget
  sessionId: string
  item: StructuredPromptItem
  respond: ChatPrompt['respond']
  onAnswered: (ask: string) => void
  onOpenChat: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const { body } = item
  const questions = useMemo(
    () => (body.kind === 'question' ? agentSessionPromptQuestions(body) : []),
    [body]
  )
  const ask = agentAskKey(target, sessionId, item)
  const shape = useMemo(() => ({ body: '', decisions: questions.map(decisionOf) }), [questions])
  const { drafts, checks, setDraft, setChecks, dropLine } = useBotItemLineDrafts(
    `agent-question:${ask}`,
    shape
  )
  const given = useAgentAnswers(({ byAsk }) => byAsk.get(ask))
  const root = useRef<HTMLDivElement>(null)
  const lines = given?.lines ?? []
  const index = Math.min(lines.length, questions.length - 1)
  const onFocus = useKeepsLostFocus(root, `${ask}:${index}`)
  const question = questions[index]
  const decision = shape.decisions[index]
  if (!question || !decision) {
    return null
  }
  const text = [question.question, ...questions.slice(1).map((next) => next.question)]
  if (!canAnswerHere(questions)) {
    return (
      <OpenInChat
        text={text.join(' · ')}
        label={t('bots.answerCard.answerInChat', 'Answer in the chat')}
        onOpen={onOpenChat}
      />
    )
  }
  const isLast = index === questions.length - 1
  const sending = given !== undefined && given.state !== 'answering'

  const take = (words: string, optionIds: string[], other?: string): void => {
    const next = [
      ...lines.slice(0, index),
      { answer: { questionId: question.id, optionIds, ...(other ? { other } : {}) }, words }
    ]
    if (!isLast) {
      keepAgentAnswerLines(ask, next)
      return
    }
    // Its field takes no more words now, and a field that loses the focus closes the card.
    if (root.current?.contains(document.activeElement)) {
      root.current.focus({ preventScroll: true })
    }
    void sendAgentAnswer(ask, next, (answers) =>
      respond(item, { kind: 'answers', answers } satisfies AgentSessionPromptResponse)
    ).then(
      (taken) => {
        if (taken) {
          questions.forEach((_, line) => dropLine(line))
          onAnswered(ask)
        } else if (useAgentAnswers.getState().byAsk.get(ask)?.state === 'answering') {
          toast.error(
            t('bots.answerCard.notTaken', 'Your answer was not sent. Try it in the chat.')
          )
        }
      },
      (error: unknown) => toast.error(botErrorMessage(error))
    )
  }
  const idOf = (label: string): string[] => {
    const at = decision.replies.findIndex((reply) => reply.label === label)
    const id = question.options[at]?.id
    return id ? [id] : []
  }
  const pick = (reply: BotItemQuickReply, edit: boolean): void => {
    if (edit && question.freeTextQuestionId) {
      setDraft(index, reply.label)
    } else {
      take(reply.label, idOf(reply.label))
    }
  }
  const checked = checks[index] ?? NO_CHECKS
  return (
    <div
      ref={root}
      {...{ [NATIVE_CHAT_BOT_QUESTION_ATTRIBUTE]: item.itemId }}
      role="group"
      aria-label={question.question}
      aria-busy={sending}
      tabIndex={-1}
      className="-mx-2 rounded-md px-2 py-1 text-[13px] leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      onFocus={onFocus}
    >
      <div className="mb-1 flex items-start gap-2 text-foreground">
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere] whitespace-pre-line">
          {question.question}
        </span>
        {questions.length > 1 ? (
          <span className="shrink-0 text-xs leading-5 text-muted-foreground tabular-nums">
            {index + 1}/{questions.length}
          </span>
        ) : null}
      </div>
      <BotItemInlineAnswerContext value>
        <div className={cn(sending && 'opacity-60')} inert={sending}>
          <BotItemQuickReplyRows
            key={index}
            question={question.question}
            quickReplies={decision.replies}
            multi={decision.multi}
            multiAction={isLast ? 'send' : 'next'}
            sendDisabled={sending}
            onPick={pick}
            checked={checked}
            onCheckedChange={(update) => setChecks(index, (old) => update(old ?? NO_CHECKS))}
            other={drafts[index] ?? ''}
            onOtherChange={(words) => setDraft(index, words)}
            onOther={(words) => {
              const typed = (drafts[index] ?? '').trim()
              take(words, decision.multi ? [...checked].flatMap(idOf) : [], typed)
              // Its draft goes once the host has it.
              return false
            }}
            onAnswerInBox={onOpenChat}
            otherInBox={!question.freeTextQuestionId}
          />
        </div>
      </BotItemInlineAnswerContext>
      {index > 0 && !sending ? (
        <button
          type="button"
          className="mt-1 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          onClick={() => keepAgentAnswerLines(ask, lines.slice(0, index - 1))}
        >
          {t('bots.answerCard.back', 'Back')}
        </button>
      ) : null}
    </div>
  )
}
