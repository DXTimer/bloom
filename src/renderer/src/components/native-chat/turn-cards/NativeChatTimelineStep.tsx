import type { ReactNode } from 'react'
import { Check, Minus, X } from 'lucide-react'
import { useIntlLocale } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

/** `said`: the agent's words or thoughts, which neither run nor finish. */
export type NativeChatStepState = 'done' | 'failed' | 'stopped' | 'running' | 'next' | 'said'

function StepMark({ state }: { state: NativeChatStepState }): React.JSX.Element {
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
        state === 'running' && 'border-2 border-primary',
        state === 'next' && 'border-[1.5px] border-muted-foreground/60'
      )}
    >
      {Icon ? (
        <Icon className="size-3" strokeWidth={3} />
      ) : state === 'said' ? (
        <span className="size-1.5 rounded-full bg-muted-foreground/60" />
      ) : null}
    </span>
  )
}

function StepTime({ timestamp }: { timestamp: number }): React.JSX.Element {
  const locale = useIntlLocale()
  const date = new Date(timestamp)
  return (
    <time dateTime={date.toISOString()}>
      {date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
    </time>
  )
}

/** One entry of the Execution card. Each brings its own piece of the card's sides, so the card spans windowed rows. */
export function NativeChatTimelineStep({
  state,
  timestamp,
  when,
  first = false,
  last = false,
  children
}: {
  /** Absent where the content has its own mark. */
  state?: NativeChatStepState
  timestamp?: number | null
  /** Stands in the time's place. */
  when?: ReactNode
  first?: boolean
  last?: boolean
  children: ReactNode
}): React.JSX.Element {
  const time = when ?? (timestamp == null ? null : <StepTime timestamp={timestamp} />)
  return (
    <div
      className={cn(
        'grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 border-x border-border bg-popover px-3.5 @min-[36rem]/native-chat-scroll:grid-cols-[1rem_2.75rem_minmax(0,1fr)]',
        first && 'rounded-t-xl border-t pt-3',
        last && 'rounded-b-xl border-b'
      )}
    >
      <div
        className={cn(
          'relative row-span-2 flex justify-center pt-1',
          // The dotted line runs through to the next entry.
          !last &&
            'before:absolute before:top-5 before:bottom-0 before:border-l before:border-dashed before:border-muted-foreground/50'
        )}
      >
        {state ? <StepMark state={state} /> : null}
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
