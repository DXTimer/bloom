import { diffNativeChatTaskLists } from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list'
import {
  buildNativeChatTaskListRows,
  nativeChatTaskListPredecessors,
  type NativeChatTaskListPredecessors,
  type NativeChatTaskListRow
} from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list-history'
import {
  isToolCallBlock,
  type NativeChatBlock,
  type NativeChatMessage
} from '../../../../../shared/native-chat/native-chat-types'
import {
  isRenderableSubagentGroup,
  normalizeSubagentState
} from '../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-summary'
import { nativeChatToolCategory } from '../../../../../shared/native-chat/tools/native-chat-tool-icon'
import { nativeChatToolRunOutcome } from '../../../../../shared/native-chat/tools/native-chat-tool-run-outcome'
import { deriveNativeChatRowContent } from '../../../../../shared/native-chat/transcript/row-content/native-chat-row-content'
import { nativeChatWorkRunEntries } from '../../../../../shared/native-chat/transcript/folding/native-chat-work-run'
import { nativeChatToolRunHeader } from '../../../../../shared/native-chat/tools/native-chat-tool-run-header'
import { isActionableStructuredAgentSessionPrompt } from '../../../../../shared/agent-session/view/structured-agent-session-live-turn'
import type {
  NativeChatMessageSlot,
  NativeChatTranscriptSlot
} from '../conversation/slots/native-chat-transcript-slots'
import type { NativeChatStepsView } from '../../../../../shared/native-chat/settings/native-chat-appearance-settings'
import { nativeChatRowIsTaskList, nativeChatRowOnlyPlans } from './native-chat-turn-cards'

/** `said`: the agent's words or thoughts, which neither run nor finish. */
export type NativeChatStepState = 'done' | 'failed' | 'stopped' | 'running' | 'next' | 'said'

export function nativeChatPlanUpdates(
  blocks: readonly NativeChatBlock[],
  predecessors: NativeChatTaskListPredecessors | undefined
): NativeChatTaskListRow[] {
  return [...buildNativeChatTaskListRows(blocks, predecessors).rows.values()]
}

export function nativeChatPlanUpdateState(
  updates: readonly NativeChatTaskListRow[]
): NativeChatStepState {
  const kinds = updates.flatMap(({ list, previous }) =>
    previous ? diffNativeChatTaskLists(previous, list).map(({ kind }) => kind) : []
  )
  return kinds.includes('failed') ? 'failed' : kinds.includes('completed') ? 'done' : 'said'
}

/** Task list updates, less those that say a task failed. */
function quietPlanRows(messages: readonly NativeChatMessage[]): ReadonlySet<NativeChatMessage> {
  const planned = messages.filter(nativeChatRowOnlyPlans)
  if (planned.length === 0) {
    return new Set()
  }
  const predecessors = nativeChatTaskListPredecessors(messages)
  return new Set(
    planned.filter(
      ({ id, blocks }) =>
        nativeChatPlanUpdateState(nativeChatPlanUpdates(blocks, predecessors.get(id))) !== 'failed'
    )
  )
}

function stepBlocks(slot: NativeChatMessageSlot): NativeChatBlock[] {
  return slot.workRun
    ? nativeChatWorkRunEntries(slot.workRun).blocks
    : deriveNativeChatRowContent(slot.message.blocks).tools
}

function drawsHelpers(slot: NativeChatMessageSlot): boolean {
  return deriveNativeChatRowContent(slot.message.blocks).subagentGroups.some(
    isRenderableSubagentGroup
  )
}

/** Whether the row only says that helpers were started, which their own rows say too. */
function onlyStartsHelpers(slot: NativeChatMessageSlot): boolean {
  const blocks = stepBlocks(slot)
  const calls = blocks.filter(isToolCallBlock)
  return (
    calls.length > 0 &&
    !drawsHelpers(slot) &&
    calls.every(({ name }) => nativeChatToolCategory(name) === 'subAgentActivity') &&
    nativeChatToolRunOutcome(blocks, {}).failedCallCount === 0
  )
}

/** Which rows the steps leave out: a list the Plan card repeats and, in Simple, its updates and the start of helpers with own rows. */
export function nativeChatStepsLeaveOut(
  view: NativeChatStepsView,
  messages: readonly NativeChatMessage[],
  slots: readonly NativeChatTranscriptSlot[]
): (slot: NativeChatMessageSlot) => boolean {
  const isPlan = (slot: NativeChatMessageSlot): boolean =>
    slot.turnKey !== undefined && nativeChatRowIsTaskList(slot.message)
  if (view === 'detailed') {
    return isPlan
  }
  const plans = quietPlanRows(messages)
  const helped = new Set(
    slots.flatMap((slot) => (slot.kind === 'message' && drawsHelpers(slot) ? [slot.turnKey] : []))
  )
  return (slot) =>
    isPlan(slot) ||
    plans.has(slot.message) ||
    (helped.has(slot.turnKey) && !slot.receipt && onlyStartsHelpers(slot))
}

function helperState(slot: NativeChatMessageSlot): NativeChatStepState {
  const { subagentGroups, backgroundTasks } = deriveNativeChatRowContent(slot.message.blocks)
  const states = new Set<string>([
    ...subagentGroups.flatMap(({ agents }) =>
      agents.map(({ state }) => normalizeSubagentState(state))
    ),
    ...backgroundTasks.map(({ state }) => state)
  ])
  const any = (...names: string[]): boolean => names.some((name) => states.has(name))
  return states.size === 0
    ? 'said'
    : any('working', 'monitoring', 'waiting')
      ? 'running'
      : any('failed', 'blocked')
        ? 'failed'
        : any('stopped', 'unverifiable')
          ? 'stopped'
          : 'done'
}

export function nativeChatStepState(
  slot: NativeChatMessageSlot,
  actionablePromptIds: readonly string[] | undefined
): NativeChatStepState {
  if (slot.receipt) {
    return isActionableStructuredAgentSessionPrompt(slot.message.id, actionablePromptIds)
      ? 'running'
      : 'done'
  }
  const blocks = stepBlocks(slot)
  if (blocks.length === 0) {
    return helperState(slot)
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

/** Whether this row is what its running turn does now, so the live tail need not say it again. */
export function nativeChatSlotIsCurrentStep(
  slot: NativeChatTranscriptSlot | undefined,
  actionablePromptIds: readonly string[] | undefined
): boolean {
  return (
    slot?.kind === 'message' &&
    slot.turnCardRow?.underWay !== undefined &&
    // A task list update is over once it is said.
    !nativeChatRowOnlyPlans(slot.message) &&
    // A background task runs beside what the agent does.
    deriveNativeChatRowContent(slot.message.blocks).backgroundTasks.length === 0 &&
    nativeChatStepState(slot, actionablePromptIds) === 'running'
  )
}
