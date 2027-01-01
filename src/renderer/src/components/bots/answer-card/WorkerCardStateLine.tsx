import { Check, CircleAlert } from 'lucide-react'
import { AgentQuestionIcon } from '@/components/agent/status/AgentQuestionIcon'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiNumberFormat } from '@/i18n/ui-intl-formatters'
import { useNow, useNowSnapshot } from '@/lib/window-activity/use-now'
import { dayOf, useFinishedWorkerTime } from '../work/finished-worker-time'
import { useNativeChatMessageTimeLabel } from '@/components/native-chat/messages/rows/NativeChatMessageTimestamp'
import type { WorkerCardState } from './worker-card-state'

const MINUTE_MS = 60_000
const HOURS = { style: 'unit', unit: 'hour', unitDisplay: 'short' } as const
const MINUTES = { style: 'unit', unit: 'minute', unitDisplay: 'short' } as const

/** "1 hr 5 min", or nothing in the first minute. */
export function useWorkingLength(since: number | undefined): string {
  const locale = useIntlLocale()
  const now = useNow(MINUTE_MS / 2, since !== undefined)
  if (since === undefined) {
    return ''
  }
  const minutes = Math.floor((now - since) / MINUTE_MS)
  const hours = Math.floor(minutes / 60)
  return [
    hours > 0 ? uiNumberFormat(HOURS, locale).format(hours) : '',
    minutes % 60 > 0 ? uiNumberFormat(MINUTES, locale).format(minutes % 60) : ''
  ]
    .filter(Boolean)
    .join(' ')
}

function useWorkerStateWords(state: WorkerCardState): string {
  const t = useTranslate()
  const length = useWorkingLength(state.kind === 'working' ? state.since : undefined)
  const at = state.kind === 'finished' ? state.at : undefined
  const time = useFinishedWorkerTime(at)
  const today = useNowSnapshot(MINUTE_MS, dayOf, at !== undefined)
  switch (state.kind) {
    case 'needs-you':
      return t('bots.chats.needsYou', 'Needs you')
    case 'failed':
      return t('bots.answerCard.failed', 'Failed')
    case 'idle':
      return t('bots.row.idle', 'Idle')
    case 'other':
      return state.words
    case 'working':
      return length
        ? t('bots.answerCard.workingFor', 'Working for {{length}}', { length })
        : t('bots.answerCard.working', 'Working')
    case 'finished':
      return at === undefined
        ? t('bots.answerCard.finished', 'Finished')
        : dayOf(at) === today
          ? t('bots.answerCard.finishedAt', 'Finished at {{time}}', { time })
          : t('bots.answerCard.finishedOn', 'Finished {{day}}', { day: time })
  }
}

/** Nothing for a state that only has words. */
function WorkerStateGlyph({ state }: { state: WorkerCardState }): React.JSX.Element | null {
  return state.kind === 'idle' || state.kind === 'other' ? null : (
    <span aria-hidden className="flex size-3 shrink-0 items-center justify-center">
      {state.kind === 'working' ? (
        <AgentWorkingSpinner size={10} />
      ) : state.kind === 'finished' ? (
        <Check className="size-3" />
      ) : state.kind === 'failed' ? (
        <CircleAlert className="size-3 text-destructive" />
      ) : (
        <AgentQuestionIcon className="size-3" />
      )}
    </span>
  )
}

export function WorkerCardStateLine({ state }: { state: WorkerCardState }): React.JSX.Element {
  const words = useWorkerStateWords(state)
  const fullTime = useNativeChatMessageTimeLabel(state.kind === 'finished' ? state.at : null)
  return (
    <div
      title={fullTime ?? undefined}
      data-worker-card-state={state.kind}
      className="flex items-center gap-1.5 text-xs leading-4 text-muted-foreground"
    >
      <WorkerStateGlyph state={state} />
      {words}
    </div>
  )
}
