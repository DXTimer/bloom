// What a hover card says of one agent's chat: its open question or permission first, else its last words.
import { useMemo, useState } from 'react'
import { KEEPS_HEIGHT_ATTRIBUTE } from '@/components/ui/use-keeps-open-card-height'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  selectBotLinkPrompt,
  targetBotLinkItem
} from '@/lib/agent-session/open/bot-link-item-target'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import { parseAskFromStatus } from '#shared/native-chat/input/native-chat-ask'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { useChatPrompt } from '../../native-chat/prompts/use-chat-prompt'
import { useStructuredAgentSessionAsyncQuestionSkip } from '../../native-chat/prompts/use-structured-agent-session-async-question-skip'
import { AgentAnsweredLine, AgentQuestion, OpenInChat } from './AgentQuestion'
import { useAgentAnswers } from './agent-answers'
import { lastChatMessage, lastStatusMessage } from './worker-last-message'

/** What it asks for in words; the command or file itself is read whole in the chat. */
function permissionWords(t: Translate, tool: string): string {
  if (/bash|shell|exec|command|terminal/i.test(tool)) {
    return t('bots.answerCard.permissionCommand', 'Asks permission to run a command')
  }
  if (/edit|write|patch|delete|file change/i.test(tool)) {
    return t('bots.answerCard.permissionFile', 'Asks permission to change a file')
  }
  return t('bots.answerCard.permission', 'Asks for your permission')
}

export function LastMessage({ text }: { text: string }): React.JSX.Element | null {
  return text ? (
    <p
      data-answer-card-message=""
      {...{ [KEEPS_HEIGHT_ATTRIBUTE]: '' }}
      className="line-clamp-5 text-[13px] leading-5 text-foreground [overflow-wrap:anywhere]"
    >
      {text}
    </p>
  ) : null
}

/** One chat's words and what it waits on; `children` is what stands over them. */
export function ChatCardBody({
  target,
  sessionId,
  fallback = '',
  showsMessage = true,
  onOpenChat,
  children
}: {
  target: RuntimeClientTarget
  sessionId: string
  /** Its last words by its status, until the chat is read. */
  fallback?: string
  showsMessage?: boolean
  onOpenChat: () => void
  /** Told whether the owner just answered here, or a question or permission is open. */
  children?: (now: 'answered' | 'asks' | null) => React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const { prompt, respond, state } = useChatPrompt(target, sessionId, {
    showsReplyText: showsMessage
  })
  const { awaiting } = useStructuredAgentSessionAsyncQuestionSkip(target, sessionId)
  const [answered, setAnswered] = useState<string | null>(null)
  const answer = useAgentAnswers(({ byAsk }) => (answered ? byAsk.get(answered) : undefined))
  const said = useMemo(
    () => (showsMessage ? lastChatMessage(state.items) : ''),
    [showsMessage, state.items]
  )
  const openAt = (itemId?: string): void => {
    if (itemId) {
      targetBotLinkItem(sessionId, itemId)
    } else {
      selectBotLinkPrompt(sessionId)
    }
    onOpenChat()
  }
  const given = answer?.state === 'sent' ? answer.lines.map(({ words }) => words).join(' · ') : null
  if (prompt?.body.kind === 'approval') {
    return (
      <>
        {children?.('asks')}
        <OpenInChat
          text={permissionWords(t, prompt.body.toolName ?? prompt.body.title)}
          label={t('bots.answerCard.readInChat', 'Read and answer it in the chat')}
          onOpen={() => openAt(prompt.itemId)}
        />
      </>
    )
  }
  // Answered here, its question may stand a moment longer until the host's update is in.
  if (prompt?.body.kind === 'question' && !given) {
    return (
      <>
        {children?.('asks')}
        <AgentQuestion
          target={target}
          sessionId={sessionId}
          item={prompt}
          respond={respond}
          onAnswered={setAnswered}
          onOpenChat={() => openAt(prompt.itemId)}
        />
      </>
    )
  }
  if (given) {
    return (
      <>
        {children?.('answered')}
        <AgentAnsweredLine words={given} />
      </>
    )
  }
  // Its answer is a message to the chat, which may join a running turn: that is written there.
  if (awaiting) {
    return (
      <>
        {children?.('asks')}
        <OpenInChat
          text={awaiting.text}
          label={t('bots.answerCard.answerInChat', 'Answer in the chat')}
          onOpen={() => openAt(awaiting.itemId)}
        />
      </>
    )
  }
  return (
    <>
      {children?.(null)}
      <LastMessage text={said || fallback} />
    </>
  )
}

/** An agent in a terminal: its answers are keys typed into it, so they are given there. */
export function TerminalCardBody({
  entry,
  asks,
  onOpen
}: {
  entry: AgentStatusEntry
  asks: boolean
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const question = asks
    ? parseAskFromStatus(entry.interactivePrompt)
        ?.questions.map((each) => each.question)
        .join(' · ')
    : null
  if (question) {
    return (
      <OpenInChat
        text={question}
        label={t('bots.answerCard.answerInChat', 'Answer in the chat')}
        onOpen={onOpen}
      />
    )
  }
  if (asks) {
    return (
      <OpenInChat
        text={
          entry.toolName
            ? permissionWords(t, entry.toolName)
            : t('bots.needs.waiting', 'Waiting for you')
        }
        label={t('bots.answerCard.readInChat', 'Read and answer it in the chat')}
        onOpen={onOpen}
      />
    )
  }
  return <LastMessage text={lastStatusMessage(entry)} />
}
