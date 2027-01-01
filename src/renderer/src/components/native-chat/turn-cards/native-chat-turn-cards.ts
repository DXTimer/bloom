// The Studio look draws a turn's work as one card. Its rows stay the transcript's own slots, so windowing, find,
// jumps and folding keep working; this only says which slot draws which part of the card.
import { isToolCallBlock } from '#shared/native-chat/native-chat-types'
import type {
  NativeChatBlock,
  NativeChatMessage,
  NativeChatToolCallBlock
} from '#shared/native-chat/native-chat-types'
import {
  nativeChatTaskListTool,
  type NativeChatTask,
  type NativeChatTaskList
} from '#shared/native-chat/input/task-lists/native-chat-task-list'
import {
  nativeChatDockedTaskList,
  nativeChatTaskListFromCall
} from '#shared/native-chat/input/task-lists/native-chat-task-list-state'
import { planDocumentChecklist } from '#shared/native-chat/input/task-lists/native-chat-plan-checklist'
import { removedTaskListPlanId } from '#shared/native-chat/input/task-lists/native-chat-task-list-frames'
import { pairToolBlocks } from '#shared/native-chat/tools/native-chat-tool-pairs'
import { isNativeChatAskCall } from '#shared/native-chat/input/questions/native-chat-ask-row'
import {
  deriveNativeChatRowContent,
  nativeChatRowRendersContent
} from '#shared/native-chat/transcript/row-content/native-chat-row-content'
import { nativeChatRowRendersProse } from '#shared/native-chat/transcript/folding/native-chat-trailing-run'
import { nativeChatToolRunOutcome } from '#shared/native-chat/tools/native-chat-tool-run-outcome'
import {
  describeNativeChatTurnStatus,
  type NativeChatTurnStatus
} from '#shared/native-chat/transcript/turns/native-chat-turn-status'
import { nativeChatCallCounts, nativeChatRunningCalls } from './native-chat-call-state'
import { nativeChatMessageSlotHeight } from '../conversation/slots/native-chat-message-slot-height'
import { oncePerHour, type NativeChatCardClock } from './native-chat-card-clock'
import type { NativeChatRowTypography } from '../viewport/virtualization/native-chat-row-height-estimate'
import type {
  NativeChatMessageSlot,
  NativeChatTranscriptSlot
} from '../conversation/slots/native-chat-transcript-slots'

export type NativeChatTurnCard = {
  /** Drawn above its row; else below it. */
  above: boolean
  /** Tool calls the turn made; its task list updates and questions are not steps. */
  steps: number
  failed: number
  plan: NativeChatTaskList | null
  /** The conversation's newest turn, whose cards start open. */
  latest: boolean
  running: boolean
  /** False for a finished turn that only kept its list: the Plan card says it all. */
  executes: boolean
  /** Nothing of the card is drawn under its head. */
  closed: boolean
  /** It has steps to fold away. */
  folds: boolean
  /** The reader folded it: only its head and a question that waits are drawn. */
  folded: boolean
  /** The call a running turn is at. */
  now?: NativeChatToolCallBlock
}

/** A slot's place in its turn's card. `last` closes the card; a running turn's live tail does that instead. */
export type NativeChatTurnCardRow = {
  first: boolean
  last: boolean
  /** On a running turn's newest row: the tasks its agent works on. */
  underWay?: readonly NativeChatTask[]
  clock: NativeChatCardClock
}

export type NativeChatTurnWork = {
  steps: number
  failed: number
  plan: NativeChatTaskList | null
  /** Whether it did more than send its list as a document. */
  executes: boolean
  /** The first and last rows that did work. */
  from: number
  to: number
  /** The agent's words before its first work: they stay above the card. */
  leads: number[]
}

type RowWork = { steps: number; failed: number; works: boolean; plan: NativeChatTaskList | null }

const rowWork = new WeakMap<NativeChatMessage, RowWork>()

function isTaskListCall(block: NativeChatBlock): boolean {
  return isToolCallBlock(block) && nativeChatTaskListTool(block.name) !== null
}

/** The task list an agent sent as a document of its own, as ACP agents do. */
function listDocumentOf({ role, blocks }: NativeChatMessage): NativeChatTaskList | null {
  const [block, ...others] = blocks
  return role !== 'user' &&
    others.length === 0 &&
    block?.type === 'text' &&
    block.presentation === 'plan-document'
    ? planDocumentChecklist(block.text)
    : null
}

function workOf(message: NativeChatMessage): RowWork {
  let work = rowWork.get(message)
  if (!work) {
    const { tools, subagentGroups, backgroundTasks } = deriveNativeChatRowContent(message.blocks)
    const own = tools.filter((block) => !isTaskListCall(block) && !isNativeChatAskCall(block))
    const calls = own.filter(isToolCallBlock)
    const { failed } = nativeChatCallCounts(tools.filter((block) => !isNativeChatAskCall(block)))
    let plan = listDocumentOf(message)
    for (const { call, result } of pairToolBlocks(tools)) {
      if (call && call.state !== 'failed' && !result?.isError) {
        plan = nativeChatTaskListFromCall(call) ?? plan
      }
    }
    work = {
      steps: calls.length,
      failed,
      works:
        calls.length > 0 ||
        failed > 0 ||
        plan !== null ||
        subagentGroups.length > 0 ||
        backgroundTasks.length > 0,
      plan
    }
    rowWork.set(message, work)
  }
  return work
}

/** Whether the row is a task list and nothing else, which its turn's Plan card shows in full. */
export function nativeChatRowIsTaskList(message: NativeChatMessage): boolean {
  return listDocumentOf(message) !== null
}

/** Whether the row only updates the task list: the timeline words the change, the Plan card shows the list. */
export function nativeChatRowOnlyPlans(message: NativeChatMessage): boolean {
  const { hasText, hasImages, tools, subagentGroups, backgroundTasks } = deriveNativeChatRowContent(
    message.blocks
  )
  return (
    message.role === 'assistant' &&
    !hasText &&
    !hasImages &&
    subagentGroups.length === 0 &&
    backgroundTasks.length === 0 &&
    tools.some(isToolCallBlock) &&
    // A failed update shows as the failed call it is.
    nativeChatToolRunOutcome(tools, {}).failedCallCount === 0 &&
    tools.every((block) => !isToolCallBlock(block) || nativeChatTaskListFromCall(block) !== null)
  )
}

export function nativeChatTurnWork(
  messages: readonly NativeChatMessage[],
  turnKeys: readonly (string | undefined)[]
): ReadonlyMap<string, NativeChatTurnWork> {
  const turns = new Map<string, NativeChatTurnWork>()
  const said = new Map<string, number[]>()
  for (const [index, message] of messages.entries()) {
    const turnKey = turnKeys[index]
    if (turnKey === undefined || message.role === 'user') {
      continue
    }
    const work = workOf(message)
    let turn = turns.get(turnKey)
    const removedPlan = removedTaskListPlanId(message)
    if (turn && removedPlan !== null && turn.plan?.planId === removedPlan) {
      turn = { ...turn, plan: null }
      turns.set(turnKey, turn)
    }
    if (!work.works) {
      if (!turn && message.role === 'assistant' && nativeChatRowRendersProse(message)) {
        said.set(turnKey, [...(said.get(turnKey) ?? []), index])
      }
      continue
    }
    turns.set(turnKey, {
      steps: (turn?.steps ?? 0) + work.steps,
      failed: (turn?.failed ?? 0) + work.failed,
      plan: work.plan ?? turn?.plan ?? null,
      executes: turn?.executes === true || !nativeChatRowIsTaskList(message),
      from: turn?.from ?? index,
      to: index,
      leads: turn?.leads ?? said.get(turnKey) ?? []
    })
  }
  return turns
}

/** Closed turns that hide more than their cards show anyway: only these have something to unfold. */
export function nativeChatTurnsThatFoldMore(
  foldedRows: ReadonlySet<number>,
  {
    messages,
    turnKeys,
    shown
  }: {
    messages: readonly NativeChatMessage[]
    turnKeys: readonly (string | undefined)[]
    shown: (message: NativeChatMessage, index: number) => boolean
  }
): ReadonlySet<string | undefined> {
  const hidden = [...foldedRows].filter((index) => {
    const message = messages[index]!
    return !shown(message, index) && nativeChatRowRendersContent(message.blocks)
  })
  return new Set(hidden.map((index) => turnKeys[index]))
}

/** `slots` less some rows; one that also draws its turn's bar or changed files keeps those. */
export function withoutNativeChatRows(
  slots: readonly NativeChatTranscriptSlot[],
  leavesOut: (slot: NativeChatMessageSlot) => boolean,
  typography: NativeChatRowTypography | undefined
): NativeChatTranscriptSlot[] {
  return slots.flatMap((slot) => {
    if (slot.kind !== 'message' || !slot.drawsMessage || !leavesOut(slot)) {
      return [slot]
    }
    if (!slot.status && !slot.turnHead && !slot.turnDiff && !slot.openedPullRequests) {
      return []
    }
    const bare = { ...slot, drawsMessage: false, folded: true }
    bare.estimatedHeight = nativeChatMessageSlotHeight(bare.message, bare, typography)
    return [bare]
  })
}

/** A finished turn too short for its time to say anything. */
export function nativeChatTurnWasInstant(status: NativeChatTurnStatus | undefined): boolean {
  return (
    status?.workedSeconds === 0 &&
    describeNativeChatTurnStatus({ ...status, elapsedSeconds: 0 }).key === 'workedFor'
  )
}

/** The newest turn its agent took up: a message still waiting for its turn opens none. */
function latestAnsweredTurn(
  messages: readonly NativeChatMessage[],
  turnKeys: readonly (string | undefined)[]
): string | undefined {
  const row = messages.findLastIndex(
    ({ role }, index) => role !== 'user' && turnKeys[index] !== undefined
  )
  return turnKeys[row]
}

/** The list docked above the message bar, unless the newest turn's own Plan card shows it. */
export function nativeChatPlanAboveComposer(
  messages: readonly NativeChatMessage[],
  turnKeys: readonly (string | undefined)[]
): NativeChatTaskList | null {
  const docked = nativeChatDockedTaskList(messages, turnKeys)
  const latest = latestAnsweredTurn(messages, turnKeys)
  return docked &&
    !messages.some(
      (message, index) => turnKeys[index] === latest && workOf(message).plan === docked
    )
    ? docked
    : null
}

export function nativeChatTasksUnderWay(
  plan: NativeChatTaskList | null | undefined
): readonly NativeChatTask[] {
  return plan?.tasks.filter(({ status }) => status === 'in_progress') ?? []
}

/** The newest call that runs, for a card too folded to draw it. */
function runningCallOf(
  { from, to }: NativeChatTurnWork,
  turnKey: string | undefined,
  messages: readonly NativeChatMessage[],
  turnKeys: readonly (string | undefined)[]
): NativeChatToolCallBlock | undefined {
  for (let index = to; index >= from; index -= 1) {
    const message = messages[index]
    if (message && turnKeys[index] === turnKey && message.role !== 'user') {
      const { tools } = deriveNativeChatRowContent(message.blocks)
      const calls = nativeChatRunningCalls(
        tools.filter((block) => !isTaskListCall(block) && !isNativeChatAskCall(block)),
        true
      )
      if (calls.length > 0) {
        return calls.at(-1)?.call
      }
    }
  }
  return undefined
}

function drawsAgentRow(slot: NativeChatMessageSlot): boolean {
  return (
    slot.drawsMessage &&
    slot.updates === undefined &&
    slot.needsYou === undefined &&
    slot.itemNotes === undefined &&
    (slot.message.role !== 'user' || slot.message.from !== undefined)
  )
}

function isCardRow(slot: NativeChatTranscriptSlot): boolean {
  return slot.kind === 'message' && slot.turnCardRow !== undefined
}

/** Leaves out the steps of cards the reader folded, less a question that waits. */
export function foldNativeChatTurnCards(
  slots: readonly NativeChatTranscriptSlot[],
  foldedCards: ReadonlySet<string>,
  waits: (slot: NativeChatMessageSlot) => boolean,
  typography: NativeChatRowTypography | undefined
): NativeChatTranscriptSlot[] {
  if (foldedCards.size === 0) {
    return [...slots]
  }
  let card: NativeChatTurnCard | null = null
  let lastKept: NativeChatTurnCardRow | null = null
  /** The row kept last is the card's head or one of its rows. */
  let joins = false
  const kept: NativeChatTranscriptSlot[] = []
  for (const slot of slots) {
    let row = slot
    if (slot.kind === 'message' && slot.turnCard) {
      const folded = slot.turnCard.folds && foldedCards.has(slot.turnKey ?? '')
      card = folded ? { ...slot.turnCard, folded, closed: true } : null
      lastKept = null
      // A missed row it hides is marked at its head, as with a folded turn's bar.
      row = card ? { ...slot, turnCard: card, turnFolds: true } : slot
      joins = true
    }
    if (row.kind !== 'message' || !card || !row.turnCardRow) {
      joins = row.kind === 'message' && row.turnCard !== undefined
      kept.push(row)
      continue
    }
    if (waits(row)) {
      if (joins && lastKept) {
        lastKept.last = false
      } else if (joins) {
        card.closed = false
      }
      lastKept = { ...row.turnCardRow, first: !joins, last: true }
      joins = true
      kept.push({ ...row, turnCardRow: lastKept })
      continue
    }
    if (row.turnCard || row.turnDiff || row.openedPullRequests) {
      const bare = { ...row, turnCardRow: undefined, drawsMessage: false, folded: true }
      bare.estimatedHeight =
        nativeChatMessageSlotHeight(bare.message, bare, typography) +
        nativeChatTurnCardPx(bare, typography)
      joins = row.turnCard !== undefined
      kept.push(bare)
    }
  }
  return kept
}

/** Moves the bar under the agent's first words and joins the work below it. */
export function markNativeChatTurnCards(
  slots: readonly NativeChatTranscriptSlot[],
  {
    messages,
    turnKeys,
    work,
    workingTurnKey,
    typography
  }: {
    messages: readonly NativeChatMessage[]
    turnKeys: readonly (string | undefined)[]
    work: ReadonlyMap<string, NativeChatTurnWork>
    /** The turn still running, whose card its live tail closes. */
    workingTurnKey: string | undefined
    typography: NativeChatRowTypography | undefined
  }
): void {
  const rowOf = new Map(messages.map((message, index) => [message.id, index]))
  const latest = latestAnsweredTurn(messages, turnKeys)
  const elsewhere = nativeChatPlanAboveComposer(messages, turnKeys)
  const lastSlotOf = new Map(
    slots.flatMap((slot, at) => (slot.turnKey === undefined ? [] : [[slot.turnKey, at] as const]))
  )
  for (const [at, opener] of slots.entries()) {
    if (opener.kind === 'message' && opener.turnDiff && opener.turnKey === latest) {
      opener.latestDiff = true
    }
    if (opener.kind !== 'message' || opener.turnHead === undefined) {
      continue
    }
    const end = lastSlotOf.get(opener.turnKey!) ?? at
    if (opener.turnHead === 'below' && !opener.status && end === at && !work.has(opener.turnKey!)) {
      // Nobody has answered yet.
      opener.turnHead = undefined
      continue
    }
    const answer = slots
      .slice(opener.turnHead === 'above' ? at : at + 1, end + 1)
      .find(
        (slot) => slot.kind === 'message' && slot.turnKey === opener.turnKey && drawsAgentRow(slot)
      )
    opener.turnHeadAt =
      (answer?.kind === 'message' ? answer.message.timestamp : null) ??
      opener.status?.startedAt ??
      null
    const turn = work.get(opener.turnKey!)
    if (!turn) {
      continue
    }
    const running = opener.turnKey === workingTurnKey
    const executes = running || turn.executes
    const lead = messages[turn.leads.at(-1) ?? -1]
    const leadAt = slots.findIndex((slot) => slot.kind === 'message' && slot.message === lead)
    const holder = slots[leadAt]
    const underLead = holder?.kind === 'message' && leadAt >= at
    const head = underLead ? holder : opener
    const headAt = underLead ? leadAt : at
    // Without an Execution card the time stays beside the agent's name.
    if (head !== opener && executes) {
      head.status = opener.status
      opener.status = undefined
      for (const moved of [opener, head]) {
        moved.estimatedHeight = nativeChatMessageSlotHeight(moved.message, moved, typography)
      }
    }
    // A head whose own row draws nothing stands on the rows after it.
    const above = !underLead && opener.turnHead === 'above' && opener.drawsMessage
    head.statusAbove = above && head.status !== undefined
    const times: (number | null)[] = []
    const clock = { messageAt: opener.turnHeadAt, hours: [] as readonly number[] }
    let row: NativeChatTurnCardRow | undefined
    let joinsHead = !above && running && headAt === end
    // A head above its own row has that row under it.
    for (let index = above ? headAt : headAt + 1; index <= end; index += 1) {
      const slot = slots[index]!
      const joins =
        executes &&
        slot.kind === 'message' &&
        (slot.turnKey === opener.turnKey || slot.turnKey === undefined) &&
        drawsAgentRow(slot) &&
        (running || (rowOf.get(slot.message.id) ?? 0) <= turn.to)
      if (!joins) {
        if (row) {
          row.last = true
        }
        row = undefined
        continue
      }
      const underHead = index === (above ? headAt : headAt + 1)
      joinsHead ||= underHead
      row = { first: !underHead && row === undefined, last: false, clock }
      times.push(slot.message.timestamp)
      slot.turnCardRow = row
    }
    clock.hours = oncePerHour(times)
    const plan = turn.plan === elsewhere ? null : turn.plan
    if (row) {
      row.last = !running
      if (running) {
        row.underWay = nativeChatTasksUnderWay(plan)
      }
    }
    head.turnCard = {
      above,
      steps: turn.steps,
      failed: turn.failed,
      plan,
      latest: opener.turnKey === latest,
      running,
      executes,
      closed: !joinsHead,
      folds: executes && (running || slots.slice(at, end + 1).some(isCardRow)),
      folded: false,
      now: running ? runningCallOf(turn, opener.turnKey, messages, turnKeys) : undefined
    }
  }
  for (const slot of slots) {
    slot.estimatedHeight += nativeChatTurnCardPx(slot, typography)
  }
}

export type NativeChatTurnOpeningPart = 'whole' | 'agent' | 'cards'

/** What of its turn's opening a row draws over its own words, and what under them. */
export function nativeChatTurnOpeningPlaces({
  turnHead,
  turnCard,
  statusAbove,
  drawsMessage
}: Pick<NativeChatMessageSlot, 'turnHead' | 'turnCard' | 'statusAbove' | 'drawsMessage'>): {
  over: NativeChatTurnOpeningPart | null
  under: NativeChatTurnOpeningPart | null
} {
  if (turnHead !== 'above' && !statusAbove) {
    return { over: null, under: 'whole' }
  }
  // A turn without a prompt opens on the agent's first words, and its cards start after them.
  return drawsMessage && turnCard?.above === false
    ? { over: 'agent', under: 'cards' }
    : { over: 'whole', under: null }
}

const PLAN_TASKS_PER_LINE = 3
const OPEN_PATCH_PX = 200
const CLOSED_DIFF_PX = 58

/** What the card parts add to a slot's estimate; opening or folding one measures it again. */
export function nativeChatTurnCardPx(
  slot: NativeChatTranscriptSlot,
  typography: NativeChatRowTypography | undefined
): number {
  if (slot.kind !== 'message') {
    return 0
  }
  const { turnHead, turnCard, turnCardRow, turnDiff, latestDiff } = slot
  const scale = typography?.spacingScale ?? 1
  const plan = turnCard?.plan
  const px =
    (turnHead ? 32 : 0) +
    (turnCard?.executes ? (plan ? 76 : 48) : 0) +
    (plan
      ? 56 + (turnCard?.latest ? Math.ceil(plan.tasks.length / PLAN_TASKS_PER_LINE) * 28 : 0)
      : 0) +
    (turnCardRow ? (turnCardRow.last ? 16 : -8) : 0) +
    (latestDiff ? OPEN_PATCH_PX : turnDiff ? CLOSED_DIFF_PX : 0)
  // Only the newest turn's changes start open.
  const files =
    turnDiff && !latestDiff
      ? nativeChatMessageSlotHeight(slot.message, slot, typography) -
        nativeChatMessageSlotHeight(slot.message, { ...slot, turnDiff: undefined }, typography)
      : 0
  return px * scale - files
}

/** Closes a running card that something follows, such as a message still waiting for its turn: the live tail cannot. */
export function closeNativeChatTurnCard(
  slots: readonly NativeChatTranscriptSlot[]
): readonly NativeChatTranscriptSlot[] {
  const at = slots.findLastIndex(
    (slot) => slot.kind === 'message' && (slot.turnCardRow || slot.turnCard)
  )
  const slot = slots[at]
  if (slot?.kind !== 'message' || at === slots.length - 1 || !nativeChatTurnCardStaysOpen(slot)) {
    return slots
  }
  return slots.with(at, {
    ...slot,
    ...(slot.turnCardRow
      ? { turnCardRow: { ...slot.turnCardRow, last: true } }
      : slot.turnCard && { turnCard: { ...slot.turnCard, closed: true } })
  })
}

/** Whether the live tail below the last slot continues its turn's card. */
export function nativeChatTurnCardStaysOpen(slot: NativeChatTranscriptSlot | undefined): boolean {
  return (
    slot?.kind === 'message' &&
    (slot.turnCardRow ? !slot.turnCardRow.last : slot.turnCard?.closed === false)
  )
}
