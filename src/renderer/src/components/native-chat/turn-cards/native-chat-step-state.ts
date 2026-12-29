import { diffNativeChatTaskLists } from '#shared/native-chat/input/task-lists/native-chat-task-list'
import {
  buildNativeChatTaskListRows,
  nativeChatTaskListPredecessors,
  type NativeChatTaskListPredecessors,
  type NativeChatTaskListRow
} from '#shared/native-chat/input/task-lists/native-chat-task-list-history'
import {
  isToolCallBlock,
  type NativeChatBlock,
  type NativeChatMessage
} from '#shared/native-chat/native-chat-types'
import {
  isRenderableSubagentGroup,
  normalizeSubagentState
} from '#shared/native-chat/transcript/subagents/native-chat-subagent-summary'
import { nativeChatToolCategory } from '#shared/native-chat/tools/native-chat-tool-icon'
import { nativeChatToolRunOutcome } from '#shared/native-chat/tools/native-chat-tool-run-outcome'
import { deriveNativeChatRowContent } from '#shared/native-chat/transcript/row-content/native-chat-row-content'
import { nativeChatWorkRunEntries } from '#shared/native-chat/transcript/folding/native-chat-work-run'
import { nativeChatToolRunHeader } from '#shared/native-chat/tools/native-chat-tool-run-header'
import { isActionableStructuredAgentSessionPrompt } from '#shared/agent-session/view/structured-agent-session-live-turn'
import type {
  NativeChatMessageSlot,
  NativeChatTranscriptSlot
} from '../conversation/slots/native-chat-transcript-slots'
import type { NativeChatStepsView } from '#shared/native-chat/settings/native-chat-appearance-settings'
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

function drawsHelpers(message: NativeChatMessage): boolean {
  return deriveNativeChatRowContent(message.blocks).subagentGroups.some(isRenderableSubagentGroup)
}

/** Whether the row only says that helpers were started, which their own rows say too. */
function onlyStartsHelpers(
  message: NativeChatMessage,
  blocks: readonly NativeChatBlock[]
): boolean {
  const calls = blocks.filter(isToolCallBlock)
  const { hasText, hasImages } = deriveNativeChatRowContent(message.blocks)
  return (
    !hasText &&
    !hasImages &&
    calls.length > 0 &&
    !drawsHelpers(message) &&
    calls.every(({ name }) => nativeChatToolCategory(name) === 'subAgentActivity') &&
    nativeChatToolRunOutcome(blocks, {}).failedCallCount === 0
  )
}

/** Rows the Plan card says it all of: a list sent as a document and, in Simple, updates of the list. */
export function nativeChatPlanCardRows(
  view: NativeChatStepsView,
  messages: readonly NativeChatMessage[]
): ReadonlySet<NativeChatMessage> {
  const documents = messages.filter(nativeChatRowIsTaskList)
  return new Set(view === 'simple' ? [...documents, ...quietPlanRows(messages)] : documents)
}

/** Rows that only start helpers of a turn that has the helpers' own rows. */
export function nativeChatHelperStartRows(
  messages: readonly NativeChatMessage[],
  turnKeys: readonly (string | undefined)[]
): ReadonlySet<NativeChatMessage> {
  const helped = new Set(turnKeys.filter((_, index) => drawsHelpers(messages[index]!)))
  return new Set(
    helped.size === 0
      ? []
      : messages.filter(
          (message, index) =>
            helped.has(turnKeys[index]) &&
            onlyStartsHelpers(message, deriveNativeChatRowContent(message.blocks).tools)
        )
  )
}

/** Which rows the steps leave out: the Plan card's and, in Simple, the start of helpers with own rows. */
export function nativeChatStepsLeaveOut(
  view: NativeChatStepsView,
  planCardRows: ReadonlySet<NativeChatMessage>,
  slots: readonly NativeChatTranscriptSlot[]
): (slot: NativeChatMessageSlot) => boolean {
  // Only a turn with a head gets a Plan card.
  const headed = new Set(
    slots.flatMap((slot) => (slot.kind === 'message' && slot.turnHead ? [slot.turnKey] : []))
  )
  const helped = new Set(
    slots.flatMap((slot) =>
      slot.kind === 'message' && drawsHelpers(slot.message) ? [slot.turnKey] : []
    )
  )
  return (slot) =>
    (planCardRows.has(slot.message) && headed.has(slot.turnKey)) ||
    (view === 'simple' &&
      helped.has(slot.turnKey) &&
      !slot.receipt &&
      onlyStartsHelpers(slot.message, stepBlocks(slot)))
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
