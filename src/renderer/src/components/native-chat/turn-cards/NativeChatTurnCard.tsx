import { useMemo, type ReactNode } from 'react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { diffNativeChatTaskLists } from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list'
import {
  buildNativeChatTaskListRows,
  type NativeChatTaskListPredecessors,
  type NativeChatTaskListRow
} from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list-history'
import type { NativeChatBlock } from '../../../../../shared/native-chat/native-chat-types'
import { deriveNativeChatRowContent } from '../../../../../shared/native-chat/transcript/row-content/native-chat-row-content'
import { nativeChatWorkRunEntries } from '../../../../../shared/native-chat/transcript/folding/native-chat-work-run'
import { nativeChatToolRunHeader } from '../../../../../shared/native-chat/tools/native-chat-tool-run-header'
import { isActionableStructuredAgentSessionPrompt } from '../../../../../shared/agent-session/view/structured-agent-session-live-turn'
import type { NativeChatTurnStatus } from '../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'
import type { NativeChatMessageSlot } from '../conversation/slots/native-chat-transcript-slots'
import type { NativeChatTranscriptRowContext } from '../messages/rows/NativeChatTranscriptRow'
import { nativeChatTaskChangeLabel } from '../tools/tasks/NativeChatTaskList'
import { NativeChatExecutionHead } from './NativeChatExecutionHead'
import { NativeChatPlanCard } from './NativeChatPlanCard'
import { NativeChatTimelineStep, type NativeChatStepState } from './NativeChatTimelineStep'
import {
  nativeChatRowOnlyPlans,
  type NativeChatTurnCard,
  type NativeChatTurnCardRow
} from './native-chat-turn-cards'

/** The turn's Plan card, when it kept a task list, and the head of its Execution card. */
export function NativeChatTurnCardHead({
  card,
  status,
  turnKey,
  worktreeId,
  expanded,
  onToggleExpanded
}: {
  card: NativeChatTurnCard
  status: NativeChatTurnStatus | undefined
  turnKey: string | undefined
  worktreeId: string | null | undefined
  expanded: boolean
  onToggleExpanded?: () => void
}): React.JSX.Element {
  return (
    <>
      {card.plan && card.plan.tasks.length > 0 ? (
        <NativeChatPlanCard
          list={card.plan}
          disclosureKey={`plan:${turnKey}:${card.latest}`}
          initialOpen={card.latest}
        />
      ) : null}
      <NativeChatExecutionHead
        card={card}
        status={status}
        worktreeId={worktreeId}
        expanded={expanded}
        onToggleExpanded={onToggleExpanded}
      />
    </>
  )
}

function planUpdates(
  blocks: readonly NativeChatBlock[],
  predecessors: NativeChatTaskListPredecessors | undefined
): NativeChatTaskListRow[] {
  return [...buildNativeChatTaskListRows(blocks, predecessors).rows.values()]
}

function planUpdateWords({ list, previous }: NativeChatTaskListRow, t: Translate): string[] {
  return previous
    ? diffNativeChatTaskLists(previous, list).map((change) => nativeChatTaskChangeLabel(change, t))
    : [
        t('studio.chat.planned', 'Made a plan of {{count}} tasks', {
          count: list.tasks.length,
          defaultValue_one: 'Made a plan of {{count}} task'
        })
      ]
}

function planUpdateState(updates: readonly NativeChatTaskListRow[]): NativeChatStepState {
  const kinds = updates.flatMap(({ list, previous }) =>
    previous ? diffNativeChatTaskLists(previous, list).map(({ kind }) => kind) : []
  )
  return kinds.includes('failed') ? 'failed' : kinds.includes('completed') ? 'done' : 'said'
}

function stepState(
  slot: NativeChatMessageSlot,
  actionablePromptIds: readonly string[] | undefined
): NativeChatStepState {
  if (slot.receipt) {
    return isActionableStructuredAgentSessionPrompt(slot.message.id, actionablePromptIds)
      ? 'running'
      : 'done'
  }
  const blocks = slot.workRun
    ? nativeChatWorkRunEntries(slot.workRun).blocks
    : deriveNativeChatRowContent(slot.message.blocks).tools
  if (blocks.length === 0) {
    return 'said'
  }
  const { live, askIsActive, failedCallCount, interruptedCallCount } = nativeChatToolRunHeader(
    blocks,
    { activeTurnIsWorking: slot.activeTurnIsWorking, trailing: slot.trailingRun }
  )
  return live || askIsActive
    ? 'running'
    : failedCallCount > 0
      ? 'failed'
      : interruptedCallCount > 0
        ? 'stopped'
        : 'done'
}

/** One transcript row as an entry of its turn's Execution card. */
export function NativeChatTurnCardStep({
  slot,
  row,
  context,
  marker,
  after,
  children
}: {
  slot: NativeChatMessageSlot
  row: NativeChatTurnCardRow
  context: Pick<NativeChatTranscriptRowContext, 'actionablePromptIds' | 'taskListPredecessors'>
  /** The "New" line, when it opens this row. */
  marker: ReactNode
  /** Rows from outside the conversation that came right after this one. */
  after: readonly ReactNode[]
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const { message } = slot
  const predecessors = context.taskListPredecessors.get(message.id)
  const updates = useMemo(
    () => (nativeChatRowOnlyPlans(message) ? planUpdates(message.blocks, predecessors) : null),
    [message, predecessors]
  )
  const words = updates?.flatMap((update) => planUpdateWords(update, t))
  return (
    <>
      {marker ? (
        <div className="-mb-4">
          <NativeChatTimelineStep first={row.first}>{marker}</NativeChatTimelineStep>
        </div>
      ) : null}
      <NativeChatTimelineStep
        state={updates ? planUpdateState(updates) : stepState(slot, context.actionablePromptIds)}
        timestamp={message.timestamp}
        first={row.first && !marker}
        last={row.last}
      >
        {words ? (
          <p className="text-sm leading-6 break-words text-chat-foreground-faint">
            {words.length > 0
              ? words.join(' · ')
              : t('components.native-chat.taskList.unchanged', 'Tasks unchanged')}
          </p>
        ) : (
          children
        )}
        {after}
      </NativeChatTimelineStep>
    </>
  )
}
