import { useContext } from 'react'
import { Check, Minus, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { NativeChatToolCallBlock } from '#shared/native-chat/native-chat-types'
import { formatToolDuration } from '#shared/native-chat/tools/native-chat-tool-identity'
import { formatNativeChatDuration } from '#shared/native-chat/transcript/turns/native-chat-turn-status'
import { useNativeChatElapsedSeconds } from '../conversation/turns/use-native-chat-elapsed-seconds'
import {
  nativeChatCallStartedAt,
  NativeChatStepRunContext,
  type NativeChatCallState
} from './native-chat-call-state'
import { nativeChatStepStateLabel } from './NativeChatTimelineStep'

function RunningTime({ startedAt }: { startedAt: number }): React.JSX.Element {
  const t = useTranslate()
  const seconds = useNativeChatElapsedSeconds(startedAt, true)
  return <span data-native-chat-call-time="">{formatNativeChatDuration(seconds, t)}</span>
}

const ICONS = { done: Check, failed: X, stopped: Minus }

/** How one call stands and how long it took, as far as its agent said. */
export function NativeChatCallOutcome({
  call,
  state
}: {
  call: NativeChatToolCallBlock
  state: NativeChatCallState | null
}): React.JSX.Element | null {
  const t = useTranslate()
  const step = useContext(NativeChatStepRunContext)
  const running = state === 'running'
  if (state === null || (running && step?.waiting)) {
    return null
  }
  const startedAt = running && step ? nativeChatCallStartedAt(call, step.messages) : null
  const Icon = running ? null : ICONS[state]
  const exitCode =
    state === 'failed' && Number.isSafeInteger(call.exitCode) && call.exitCode !== 0
      ? call.exitCode
      : undefined
  const duration = running ? null : formatToolDuration(call.durationMs, t)
  return (
    <span
      data-native-chat-call-state={state}
      className={cn(
        'ml-auto flex shrink-0 items-center gap-1 pl-2 font-sans text-xs text-chat-foreground-faint tabular-nums',
        state === 'failed' && 'text-destructive'
      )}
    >
      {Icon ? <Icon aria-hidden className="size-3" strokeWidth={2.5} /> : null}
      <span className={cn(running && 'sr-only')}>{nativeChatStepStateLabel(state, t)}</span>
      {exitCode === undefined ? null : (
        <span>
          · {t('components.native-chat.tool.exitCode', 'exit {{value0}}', { value0: exitCode })}
        </span>
      )}
      {duration ? <span>· {duration}</span> : null}
      {startedAt === null ? null : <RunningTime startedAt={startedAt} />}
    </span>
  )
}
