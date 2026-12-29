import type { ReactNode } from 'react'
import { Check, Minus, X } from 'lucide-react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  nativeChatTaskLabel,
  occurrenceKeyed,
  type NativeChatTask
} from '#shared/native-chat/input/task-lists/native-chat-task-list'
import { NativeChatMessageTimestamp } from '../messages/rows/NativeChatMessageTimestamp'
import type { NativeChatStepState } from './native-chat-step-state'
import { NativeChatStepSpinner } from './NativeChatStepSpinner'

export function nativeChatStepStateLabel(state: NativeChatStepState, t: Translate): string | null {
  switch (state) {
    case 'done':
      return t('studio.chat.stepDone', 'Done')
    case 'failed':
      return t('studio.chat.stepFailed', 'Failed')
    case 'stopped':
      return t('studio.chat.stepStopped', 'Stopped')
    case 'running':
      return t('studio.chat.stepRunning', 'Running')
    case 'next':
    case 'said':
      return null
  }
}

function StepMark({
  state,
  moving
}: {
  state: NativeChatStepState
  moving: boolean
}): React.JSX.Element {
  const Icon = { done: Check, failed: X, stopped: Minus, running: null, next: null, said: null }[
    state
  ]
  return (
    <span
      aria-hidden
      data-step-state={state}
      className={cn(
        'relative z-1 flex size-4 items-center justify-center rounded-full bg-popover',
        state === 'done' && 'bg-agent-done text-popover',
        state === 'failed' && 'bg-destructive text-popover',
        state === 'stopped' && 'bg-muted-foreground text-popover',
        state === 'running' && !moving && 'border-2 border-primary',
        state === 'next' && 'border-[1.5px] border-muted-foreground/60'
      )}
    >
      {state === 'running' && moving ? (
        <NativeChatStepSpinner />
      ) : Icon ? (
        <Icon className="size-3" strokeWidth={3} />
      ) : state === 'said' ? (
        <span className="size-1.5 rounded-full bg-muted-foreground/60" />
      ) : null}
    </span>
  )
}

/** The name of what the agent works on, over the step that does it. */
export function NativeChatTasksUnderWay({
  tasks
}: {
  tasks: readonly NativeChatTask[]
}): React.JSX.Element {
  return (
    <>
      {occurrenceKeyed(tasks, ({ content }) => content).map(([task, key]) => (
        <p
          key={key}
          className="text-sm leading-6 font-semibold break-words text-chat-foreground-strong"
        >
          {nativeChatTaskLabel(task)}
        </p>
      ))}
    </>
  )
}

/** One entry of the Execution card. Each brings its own piece of the card's sides, so the card spans windowed rows. */
export function NativeChatTimelineStep({
  state,
  moving = false,
  timestamp,
  when,
  first = false,
  last = false,
  continues = false,
  children
}: {
  /** Absent where the content has its own mark. */
  state?: NativeChatStepState
  /** Turns the mark of a running entry. */
  moving?: boolean
  timestamp?: number | null
  /** Stands in the time's place. */
  when?: ReactNode
  first?: boolean
  last?: boolean
  /** More of the entry above. */
  continues?: boolean
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const label = state && nativeChatStepStateLabel(state, t)
  const time =
    when ?? (timestamp == null ? null : <NativeChatMessageTimestamp timestamp={timestamp} />)
  return (
    <div
      className={cn(
        'grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 border-x border-border bg-popover px-3.5 @min-[36rem]/native-chat-scroll:grid-cols-[1rem_3.75rem_minmax(0,1fr)]',
        first && 'rounded-t-xl border-t pt-3',
        last && 'rounded-b-xl border-b'
      )}
    >
      <div
        className={cn(
          'relative row-span-2 flex justify-center pt-1',
          // The dotted line runs through to the next entry.
          !last &&
            'before:absolute before:bottom-0 before:border-l before:border-dashed before:border-muted-foreground/50',
          continues ? 'before:top-0' : 'before:top-5'
        )}
      >
        {state ? <StepMark state={state} moving={moving} /> : null}
        {label ? <span className="sr-only">{label}</span> : null}
      </div>
      <div className="col-start-2 text-xs leading-6 text-chat-foreground-faint tabular-nums @max-[36rem]/native-chat-scroll:empty:hidden">
        {time}
      </div>
      <div className="col-start-2 min-w-0 pb-3 @min-[36rem]/native-chat-scroll:col-start-3 @min-[36rem]/native-chat-scroll:row-start-1">
        {children}
      </div>
    </div>
  )
}
