import { Check, ClipboardList, Minus, X } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  nativeChatCompletedTaskCount,
  nativeChatTaskLabel,
  occurrenceKeyed,
  type NativeChatTask,
  type NativeChatTaskList
} from '#shared/native-chat/input/task-lists/native-chat-task-list'
import { useNativeChatDisclosure } from '../messages/disclosure/native-chat-disclosure-store'
import { NativeChatTimelineRightSlot } from '../messages/events/native-chat-timeline-row'
import { nativeChatTaskStatusLabel } from '../tools/tasks/NativeChatTaskList'
import { NATIVE_CHAT_CARD_CLASS, NATIVE_CHAT_CARD_HEAD_CLASS } from './native-chat-card-class'

function PlanStep({ task, number }: { task: NativeChatTask; number: number }): React.JSX.Element {
  const t = useTranslate()
  const { status } = task
  const Icon = { completed: Check, skipped: Minus, failed: X, in_progress: null, pending: null }[
    status
  ]
  return (
    <li className="flex min-w-0 items-start gap-2">
      <span
        aria-hidden
        className={cn(
          'flex size-5 shrink-0 items-center justify-center border text-xs tabular-nums',
          status === 'completed'
            ? 'rounded-md border-primary bg-primary text-primary-foreground'
            : 'rounded-full border-muted-foreground/60 text-chat-foreground-faint',
          status === 'in_progress' && 'border-primary font-semibold text-(--studio-accent-ink)',
          status === 'failed' && 'border-destructive text-destructive'
        )}
      >
        {Icon ? <Icon className="size-3.5" strokeWidth={2.5} /> : number}
      </span>
      <span
        className={cn(
          'min-w-0 break-words',
          status === 'in_progress' ? 'font-semibold text-chat-foreground-strong' : undefined,
          status === 'skipped' && 'line-through'
        )}
      >
        <span className="sr-only">{nativeChatTaskStatusLabel(task, t)}: </span>
        {Icon ? <span className="tabular-nums">{number} </span> : null}
        {nativeChatTaskLabel(task)}
      </span>
    </li>
  )
}

/** The agent's task list, as its turn left it. */
export function NativeChatPlanCard({
  list,
  disclosureKey,
  initialOpen
}: {
  list: NativeChatTaskList
  disclosureKey: string
  initialOpen: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { open, setOpen } = useNativeChatDisclosure(disclosureKey, initialOpen)
  return (
    <Collapsible open={open} onOpenChange={setOpen} asChild>
      <div data-native-chat-plan-card="" className={NATIVE_CHAT_CARD_CLASS}>
        <CollapsibleTrigger asChild>
          <button type="button" className={NATIVE_CHAT_CARD_HEAD_CLASS}>
            <ClipboardList aria-hidden className="size-4 shrink-0 text-primary" />
            <span className="font-semibold text-chat-foreground-strong">
              {t('studio.chat.plan', 'Plan')}
            </span>
            <span className="min-w-0 flex-1 truncate text-chat-foreground-faint">
              {open
                ? null
                : t('studio.chat.tasksDone', '{{completed}} of {{count}} tasks done', {
                    completed: nativeChatCompletedTaskCount(list),
                    count: list.tasks.length,
                    defaultValue_one: '{{completed}} of {{count}} task done'
                  })}
            </span>
            <NativeChatTimelineRightSlot
              kind="chevron"
              revealOnHover={false}
              open={open}
              className="ms-0 size-4"
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent animation="height">
          <ol className="flex flex-wrap gap-x-6 gap-y-2 px-3.5 pb-3 text-sm text-chat-foreground">
            {occurrenceKeyed(list.tasks, (task) => task.content).map(([task, key], index) => (
              <PlanStep key={key} task={task} number={index + 1} />
            ))}
          </ol>
          {list.explanation ? (
            <p className="whitespace-pre-wrap break-words px-3.5 pb-3 text-xs text-chat-foreground-faint">
              {list.explanation}
            </p>
          ) : null}
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}
