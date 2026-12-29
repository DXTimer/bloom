import { useContext } from 'react'
import { Activity } from 'lucide-react'
import { describeLatestToolCall } from '#shared/native-chat/tools/native-chat-tool-activity'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { workspaceOwnerKeys } from '@/lib/workspace/ownership/worktree-runtime-owner-state'
import {
  EXECUTION_HOST_LABEL_FIELDS,
  selectWorktreeHostDisplayLabel
} from '@/runtime/hosts/display/execution-host-display-label'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import {
  nativeChatCompletedTaskCount,
  nativeChatTaskLabel,
  type NativeChatTaskList
} from '#shared/native-chat/input/task-lists/native-chat-task-list'
import {
  describeNativeChatTurnStatus,
  type NativeChatTurnStatus
} from '#shared/native-chat/transcript/turns/native-chat-turn-status'
import { nativeChatTurnStatusLabel } from '../conversation/turns/NativeChatWorkingStatus'
import { useNativeChatElapsedSeconds } from '../conversation/turns/use-native-chat-elapsed-seconds'
import { NativeChatTimelineRightSlot } from '../messages/events/native-chat-timeline-row'
import { NativeChatTranscriptScrollContext } from '../viewport/scroll/native-chat-transcript-scroll-context'
import { NATIVE_CHAT_CARD_CLASS, NATIVE_CHAT_CARD_HEAD_CLASS } from './native-chat-card-class'
import { NativeChatStepsMenu } from './NativeChatStepsMenu'
import {
  nativeChatTasksUnderWay,
  nativeChatTurnWasInstant,
  type NativeChatTurnCard
} from './native-chat-turn-cards'
import { NativeChatStepSpinner } from './NativeChatStepSpinner'

function TaskProgress({ list }: { list: NativeChatTaskList }): React.JSX.Element {
  const t = useTranslate()
  const done = nativeChatCompletedTaskCount(list)
  const count = list.tasks.length
  const words = t('studio.chat.tasksDone', '{{completed}} of {{count}} tasks done', {
    completed: done,
    count,
    defaultValue_one: '{{completed}} of {{count}} task done'
  })
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pr-3.5 pb-3 pl-10 text-xs text-chat-foreground-faint">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={count}
        aria-valuenow={done}
        aria-valuetext={words}
        className="h-1.5 min-w-0 flex-[1_1_8rem] overflow-hidden rounded-full bg-border"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${(done / count) * 100}%` }}
        />
      </div>
      <span className="shrink-0 tabular-nums">{words}</span>
    </div>
  )
}

/** Where a turn ran, how much it did and for how long: the turn's bar as the head of its card. */
export function NativeChatExecutionHead({
  card,
  status,
  worktreeId,
  waiting,
  onToggleFold
}: {
  card: NativeChatTurnCard
  /** Absent for an old turn whose time nobody recorded. */
  status: NativeChatTurnStatus | undefined
  worktreeId: string | null | undefined
  /** The turn waits for the person, which a row below says. */
  waiting: boolean
  onToggleFold: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const computer = useAppStoreFields(
    [...workspaceOwnerKeys, ...EXECUTION_HOST_LABEL_FIELDS],
    (state) => (worktreeId ? selectWorktreeHostDisplayLabel(state, worktreeId) : null)
  )
  const transcriptScroll = useContext(NativeChatTranscriptScrollContext)
  const live = status !== undefined && status.workedSeconds == null
  const elapsedSeconds = useNativeChatElapsedSeconds(status?.startedAt ?? null, live)
  const facts: { key: string; words: React.ReactNode }[] = []
  if (computer) {
    facts.push({
      key: 'place',
      words: card.running
        ? t('studio.chat.runningOn', 'Running on {{computer}}', { computer })
        : t('studio.chat.ranOn', 'Ran on {{computer}}', { computer })
    })
  }
  if (card.steps > 0) {
    facts.push({
      key: 'steps',
      words: t('studio.chat.steps', '{{count}} steps', {
        count: card.steps,
        defaultValue_one: '{{count}} step'
      })
    })
  }
  if (card.failed > 0) {
    facts.push({
      key: 'failed',
      words: (
        <span className="text-destructive">
          {t('studio.chat.failedSteps', '{{count}} failed', { count: card.failed })}
        </span>
      )
    })
  }
  if (status && !nativeChatTurnWasInstant(status)) {
    const { key, duration } = describeNativeChatTurnStatus(
      { workedSeconds: status.workedSeconds, elapsedSeconds, verdict: status.verdict },
      t
    )
    facts.push({
      key: 'time',
      words: (
        <span className={cn(key === 'failedAfter' && 'text-destructive')}>
          {nativeChatTurnStatusLabel(key, duration, t)}
        </span>
      )
    })
  }
  const [task] = nativeChatTasksUnderWay(card.plan)
  const now =
    card.folded && card.running && !waiting
      ? card.now
        ? describeLatestToolCall(card.now).label
        : task
          ? nativeChatTaskLabel(task)
          : t('components.native-chat.status.working', 'Working…')
      : null
  const content = (
    <>
      {now === null ? (
        <Activity aria-hidden className="mt-0.5 size-4 shrink-0 self-start text-primary" />
      ) : (
        <NativeChatStepSpinner className="mt-0.5 self-start" />
      )}
      <span className="me-7 flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5">
        <span className="font-semibold text-chat-foreground-strong">
          {t('studio.chat.execution', 'Execution')}
        </span>
        <span className="flex min-w-0 flex-wrap text-chat-foreground-faint tabular-nums">
          {facts.map((fact) => (
            <span key={fact.key} className="not-last:after:mx-1.5 not-last:after:content-['·']">
              {fact.words}
            </span>
          ))}
        </span>
        {now === null ? null : (
          <span
            data-native-chat-execution-now=""
            dir="auto"
            title={now}
            className="w-full min-w-0 truncate text-chat-foreground"
          >
            {now}
          </span>
        )}
      </span>
    </>
  )
  return (
    <div
      data-native-chat-execution-card=""
      className={cn(NATIVE_CHAT_CARD_CLASS, !card.closed && 'rounded-b-none border-b-0')}
    >
      <div className="relative">
        {card.folds ? (
          <button
            type="button"
            data-native-chat-turn-status={live ? 'active' : 'settled'}
            aria-expanded={!card.folded}
            className={NATIVE_CHAT_CARD_HEAD_CLASS}
            onClick={() => {
              if (card.folded && !live) {
                transcriptScroll?.readerLeavesEnd()
              }
              onToggleFold()
            }}
          >
            {content}
            <NativeChatTimelineRightSlot
              kind="chevron"
              revealOnHover={false}
              open={!card.folded}
              className="ms-0 size-4"
            />
          </button>
        ) : (
          <div
            data-native-chat-turn-status={live ? 'active' : 'settled'}
            className={NATIVE_CHAT_CARD_HEAD_CLASS}
          >
            {content}
          </div>
        )}
        <div
          className={cn(
            'absolute inset-y-0 flex items-center',
            card.folds ? 'right-9' : 'right-2.5'
          )}
        >
          <NativeChatStepsMenu />
        </div>
      </div>
      {card.plan && card.plan.tasks.length > 0 ? <TaskProgress list={card.plan} /> : null}
    </div>
  )
}
