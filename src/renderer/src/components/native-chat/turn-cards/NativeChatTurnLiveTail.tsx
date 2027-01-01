import type { ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { visibleWithOverflow } from '#shared/list-overflow'
import { occurrenceKeyed } from '#shared/native-chat/input/task-lists/native-chat-task-list'
import type { NativeChatTranscriptSlot } from '../conversation/slots/native-chat-transcript-slots'
import { NativeChatTasksUnderWay, NativeChatTimelineStep } from './NativeChatTimelineStep'
import { nativeChatSlotIsCurrentStep, nativeChatStepState } from './native-chat-step-state'
import { nativeChatTasksUnderWay, nativeChatTurnCardStaysOpen } from './native-chat-turn-cards'

const SHOWN_NEXT_TASKS = 5

/** What a running turn does now and next; closes its card. Without a card, just the live row. */
export function NativeChatTurnLiveTail({
  slots,
  busy,
  idle,
  keeps,
  actionablePromptIds,
  children
}: {
  slots: readonly NativeChatTranscriptSlot[]
  /** `children` draws a live row. */
  busy: boolean
  /** That row says only that the agent works. */
  idle: boolean
  /** That row matters while the card is folded too: a question that waits, a retry. */
  keeps: boolean
  actionablePromptIds: readonly string[] | undefined
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const last = slots.at(-1)
  const holder = slots.findLast((slot) => slot.kind === 'message' && slot.turnCard)
  if (!nativeChatTurnCardStaysOpen(last)) {
    const folded = holder?.kind === 'message' && holder.turnCard?.running && holder.turnCard.folded
    // The folded head says what the agent does.
    return <>{folded && busy && !keeps ? null : children}</>
  }
  const clock = last?.kind === 'message' ? last.turnCardRow?.clock : undefined
  const plan = holder?.kind === 'message' ? holder.turnCard?.plan : null
  const namedAbove = nativeChatSlotIsCurrentStep(last, actionablePromptIds)
  // Between two calls the step above is over, but keeps the name of its task.
  const shownAbove =
    namedAbove &&
    last?.kind === 'message' &&
    nativeChatStepState(last, actionablePromptIds) === 'running'
  const underWay = namedAbove ? [] : nativeChatTasksUnderWay(plan)
  const { visible: next, hiddenCount } = visibleWithOverflow(
    (plan?.tasks ?? []).filter(({ status }) => status === 'pending'),
    SHOWN_NEXT_TASKS
  )
  const nothingNow = shownAbove ? idle : !busy && underWay.length === 0
  if (nothingNow && next.length === 0) {
    return (
      <div className="relative -mt-0.5 min-h-3.5 rounded-b-xl border-x border-b border-border bg-popover">
        {shownAbove ? null : children}
      </div>
    )
  }
  return (
    <div data-native-chat-turn-live-tail="">
      {!shownAbove ? (
        <NativeChatTimelineStep
          state="running"
          when={t('studio.chat.now', 'Now')}
          clock={clock}
          last={next.length === 0}
        >
          <NativeChatTasksUnderWay tasks={underWay} />
          {children}
        </NativeChatTimelineStep>
      ) : idle ? null : (
        <NativeChatTimelineStep continues clock={clock} last={next.length === 0}>
          {children}
        </NativeChatTimelineStep>
      )}
      {occurrenceKeyed(next, ({ content }) => content).map(([task, key], index) => (
        <NativeChatTimelineStep
          key={key}
          state="next"
          when={t('studio.chat.next', 'Next')}
          clock={clock}
          last={index === next.length - 1}
        >
          <p className="text-sm leading-6 break-words text-chat-foreground-faint">
            {task.content}
            {hiddenCount > 0 && index === next.length - 1 ? (
              <span className="ml-2 text-xs">
                {t('studio.chat.moreTasks', '+{{count}} more', { count: hiddenCount })}
              </span>
            ) : null}
          </p>
        </NativeChatTimelineStep>
      ))}
    </div>
  )
}
