import type { ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { visibleWithOverflow } from '../../../../../shared/list-overflow'
import { occurrenceKeyed } from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list'
import type { NativeChatTranscriptSlot } from '../conversation/slots/native-chat-transcript-slots'
import { NativeChatTasksUnderWay, NativeChatTimelineStep } from './NativeChatTimelineStep'
import { nativeChatSlotIsCurrentStep } from './native-chat-step-state'
import { nativeChatTasksUnderWay, nativeChatTurnCardStaysOpen } from './native-chat-turn-cards'

const SHOWN_NEXT_TASKS = 5

/** What a running turn does now and next; closes its card. Without a card, just the live row. */
export function NativeChatTurnLiveTail({
  slots,
  busy,
  idle,
  actionablePromptIds,
  children
}: {
  slots: readonly NativeChatTranscriptSlot[]
  /** `children` draws a live row. */
  busy: boolean
  /** That row says only that the agent works. */
  idle: boolean
  actionablePromptIds: readonly string[] | undefined
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  if (!nativeChatTurnCardStaysOpen(slots.at(-1))) {
    return <>{children}</>
  }
  const holder = slots.findLast((slot) => slot.kind === 'message' && slot.turnCard)
  const plan = holder?.kind === 'message' ? holder.turnCard?.plan : null
  const shownAbove = nativeChatSlotIsCurrentStep(slots.at(-1), actionablePromptIds)
  const { visible: next, hiddenCount } = visibleWithOverflow(
    (plan?.tasks ?? []).filter(({ status }) => status === 'pending'),
    SHOWN_NEXT_TASKS
  )
  const nothingNow = shownAbove ? idle : !busy && nativeChatTasksUnderWay(plan).length === 0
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
          last={next.length === 0}
        >
          <NativeChatTasksUnderWay tasks={nativeChatTasksUnderWay(plan)} />
          {children}
        </NativeChatTimelineStep>
      ) : idle ? null : (
        <NativeChatTimelineStep continues last={next.length === 0}>
          {children}
        </NativeChatTimelineStep>
      )}
      {occurrenceKeyed(next, ({ content }) => content).map(([task, key], index) => (
        <NativeChatTimelineStep
          key={key}
          state="next"
          when={t('studio.chat.next', 'Next')}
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
