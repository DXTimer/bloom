// Which of a bot's workers go behind the count under their chat, and whether one of those is news.
import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { useShallow } from '@/store/shallow'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields, useAppStoreFieldsWhen } from '@/store/use-app-store-keys'
import type { AppState } from '@/store/types'
import { useWorktreeActivityStatuses } from '@/components/sidebar/workspace-card/activity/use-worktree-activity-statuses'
import { lineageFields } from '@/components/sidebar/workspace-card/activity/worktree-agent-rows-projection'
import { selectWorkspaceShowsUnread } from '@/components/sidebar/workspace-card/slots/worktree-card-slot-rollup'
import type { Bot } from '#shared/bot-types'
import {
  botChatFinishedFoldId,
  botChatFoldKey,
  type BotChatTreeChat,
  type BotChatTreeRead
} from '#shared/bots/chat-tree/bot-chat-tree'
import type { BotLineLive } from '#shared/bots/sidebar/bot-sidebar-chat-groups'
import {
  finishedBotWorkspaces,
  type BotSidebarChatView,
  type BotSidebarFinishedInput
} from '#shared/bots/sidebar/bot-sidebar-tree'
import { botWorkerTasks, isBotWorkspaceFinished } from '#shared/bots/work/bot-worker-title'
import { getWorktreeHostIdentity } from '#shared/worktree/host-qualified-identity'
import type { WorktreeStatus } from '#shared/worktree/row-display/worktree-status-rollup'
import type { Worktree } from '#shared/worktree/types'

const CALM: ReadonlySet<WorktreeStatus> = new Set(['active', 'done', 'inactive'])
const NONE: ReadonlyMap<string, number> = new Map()

/** The line and every workspace under it, once each. */
function withDescendants(
  line: Worktree,
  children: ReadonlyMap<string, Worktree[]>,
  seen = new Map<string, Worktree>()
): Worktree[] {
  const identity = getWorktreeHostIdentity(line)
  if (!seen.has(identity)) {
    seen.set(identity, line)
    children.get(identity)?.forEach((child) => withDescendants(child, children, seen))
  }
  return [...seen.values()]
}

/** What `buildBotSidebarTree` needs to put finished workers behind a count. */
export function useBotFinishedLines({
  bot,
  chats,
  listed,
  tasks,
  workspaces,
  lineageChildrenByParentIdentity,
  lineLive,
  steps,
  held
}: {
  bot: Bot
  /** Every chat of the read, for where a worker still runs. */
  chats: readonly BotChatTreeChat[]
  listed: readonly BotChatTreeChat[]
  tasks: BotChatTreeRead['workspaceTasks']
  workspaces: readonly Worktree[]
  lineageChildrenByParentIdentity: ReadonlyMap<string, Worktree[]>
  lineLive: BotLineLive | undefined
  steps: Readonly<Record<string, number>>
  held: boolean
}) {
  const { hostId } = bot
  const isDone = useMemo(() => {
    const finished = finishedBotWorkspaces(chats)
    const taskOf = botWorkerTasks(tasks, hostId)
    return (line: Pick<Worktree, 'id' | 'hostId'>): boolean =>
      taskOf(line)?.done === true || isBotWorkspaceFinished(finished, line, hostId)
  }, [chats, tasks, hostId])
  // A line speaks for the workspaces under it as well.
  const families = useMemo(
    () =>
      new Map(
        workspaces.map(
          (line) => [line, withDescendants(line, lineageChildrenByParentIdentity)] as const
        )
      ),
    [workspaces, lineageChildrenByParentIdentity]
  )
  const watched = useMemo(
    () => [...new Set([...families.values()].flat().map(({ id }) => id))],
    [families]
  )
  const statuses = useWorktreeActivityStatuses(watched)
  const loud = useMemo(() => {
    const running = new Set(
      chats.flatMap((chat) => chat.running.map(({ worktreeId }) => worktreeId))
    )
    return new Set(
      watched.filter(
        (id) => running.has(id) || lineLive?.has(id) || !CALM.has(statuses.get(id) ?? 'inactive')
      )
    )
  }, [chats, lineLive, statuses, watched])
  const foldKeys = useMemo(
    () => listed.map(({ chatId }) => botChatFoldKey(hostId, bot.id, botChatFinishedFoldId(chatId))),
    [listed, hostId, bot.id]
  )
  const folds = useAppStoreFields(
    ['botChatFolds'],
    useShallow((s) => foldKeys.map((key) => s.botChatFolds[key]))
  )
  const [shown, setShown] = useState(NONE)
  const input = useMemo((): BotSidebarFinishedInput<Worktree> => {
    const open = new Set(
      listed.flatMap(({ chatId }, index) => (folds[index] === 'open' ? [chatId] : []))
    )
    return {
      isDone,
      isCalm: (line) => !families.get(line)?.some(({ id }) => loud.has(id)),
      placeOf: (line) => (held ? shown.get(getWorktreeHostIdentity(line)) : undefined),
      isOpen: (chatId) => open.has(chatId),
      stepsOf: (chatId) => steps[botChatFinishedFoldId(chatId)] ?? 0
    }
  }, [listed, folds, isDone, families, loud, held, shown, steps])
  return { input, isDone, setShown }
}

/** Remembers the lines shown before the counts, which stay there while the owner is in the list. */
export function useShownBotLines(
  views: readonly BotSidebarChatView<Worktree>[],
  setShown: (shown: ReadonlyMap<string, number>) => void
): void {
  const key = JSON.stringify(
    views.flatMap(({ open, lines }) => (open ? lines.map(getWorktreeHostIdentity) : []))
  )
  useLayoutEffect(() => {
    const ids: string[] = JSON.parse(key)
    setShown(new Map(ids.map((id, place) => [id, place])))
  }, [key, setShown])
}

export function toggleBotFinishedLines(bot: Bot, chatId: string, open: boolean): void {
  appStoreActions.setBotChatFold(
    bot.hostId,
    bot.id,
    botChatFinishedFoldId(chatId),
    // Closed is what a chat without a choice has.
    open ? null : 'open'
  )
}

/** Whether the owner has not looked at one of these yet, which its own line says in bold. */
export function useAnyLineUnread(lines: readonly Worktree[]): boolean {
  const select = useCallback(
    (state: Pick<AppState, (typeof lineageFields)[number]>) =>
      lines.some((line) => selectWorkspaceShowsUnread(state, line)),
    [lines]
  )
  return useAppStoreFieldsWhen(lines.length > 0, lineageFields, select, false)
}
