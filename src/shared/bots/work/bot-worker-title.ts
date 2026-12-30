// What a bot's worker lines are called: the worker's task, unless a person named the workspace.
import { LOCAL_EXECUTION_HOST_ID } from '../../execution-host/execution-host'
import { getRuntimePathBasename } from '../../file-access/cross-platform-path'
import type { Worktree } from '../../worktree/types'
import { clipActivityTitle } from './bot-activity-recorded-workers'
import type { BotWorkspaceTask } from '../chat-tree/bot-chat-tree'
import type { finishedBotWorkspaces } from '../sidebar/bot-sidebar-tree'
import type { BotChatTreePlaced } from '../chat-tree/bot-chat-tree-model'
import { botDispatchHost, botWorkspaceHostKey } from '../workspaces/bot-workspace-chats'

const startOf = ({ startedAt, at }: BotChatTreePlaced['dispatch']): number => startedAt ?? at

/** A chat worker is its session, a terminal worker its pane; one on a paired server names neither. */
const workerKeyOf = (dispatch: BotChatTreePlaced['dispatch']): string =>
  dispatch.workerSessionId ?? dispatch.workerPaneKey ?? dispatch.id

/** Each workspace's task, keyed as `workspaceChatsByHost` is. `exists` answers for this host's own workspaces. */
export function botWorkspaceTasks(
  placed: readonly BotChatTreePlaced[],
  exists: (worktreeId: string) => boolean = () => true
): Record<string, BotWorkspaceTask> {
  type Titled = BotChatTreePlaced['dispatch'] & { title: string }
  const newest = new Map<string, Titled>()
  const firstOfWorker = new Map<string, Titled>()
  const open = new Set<string>()
  for (const { dispatch } of placed) {
    const { worktreeId, title } = dispatch
    if (worktreeId && !dispatch.settled) {
      open.add(botWorkspaceHostKey(botDispatchHost(dispatch), worktreeId))
    }
    if (!worktreeId || !title) {
      continue
    }
    const task = { ...dispatch, title }
    const worker = workerKeyOf(task)
    const first = firstOfWorker.get(worker)
    if (!first || startOf(task) < startOf(first)) {
      firstOfWorker.set(worker, task)
    }
    const host = botDispatchHost(dispatch)
    const key = botWorkspaceHostKey(host, worktreeId)
    const current = newest.get(key)
    if (
      current
        ? startOf(task) > startOf(current)
        : host !== LOCAL_EXECUTION_HOST_ID || exists(worktreeId)
    ) {
      newest.set(key, task)
    }
  }
  return Object.fromEntries(
    [...newest].map(([key, latest]) => {
      const { title } = firstOfWorker.get(workerKeyOf(latest)) ?? latest
      return [
        key,
        {
          title: clipActivityTitle(title),
          ...(latest.workerSessionId ? { sessionId: latest.workerSessionId } : {}),
          ...(latest.title === title ? {} : { latest: clipActivityTitle(latest.title) }),
          ...(open.has(key)
            ? {}
            : latest.failed
              ? { failed: true as const }
              : { done: true as const, ...(latest.undated ? {} : { doneAt: latest.at }) })
        }
      ]
    })
  )
}

export type BotWorkerTaskOf = (
  worktree: Pick<Worktree, 'id' | 'hostId'>
) => BotWorkspaceTask | undefined

/** Reads the host's tasks for the viewer's rows: `local` in them is the bot's host, not the viewer's. */
export function botWorkerTasks(
  tasks: Readonly<Record<string, BotWorkspaceTask>> | undefined,
  botHostId: string
): BotWorkerTaskOf {
  return (worktree) => {
    const key = tasks && botHostKeyOf(worktree, botHostId)
    return key && Object.hasOwn(tasks, key) ? tasks[key] : undefined
  }
}

/** The viewer's row as the bot's host names it; undefined for one only the viewer's computer has. */
function botHostKeyOf(
  { id, hostId = LOCAL_EXECUTION_HOST_ID }: Pick<Worktree, 'id' | 'hostId'>,
  botHostId: string
): string | undefined {
  return hostId === LOCAL_EXECUTION_HOST_ID && hostId !== botHostId
    ? undefined
    : botWorkspaceHostKey(hostId === botHostId ? LOCAL_EXECUTION_HOST_ID : hostId, id)
}

/** `finished` as `finishedBotWorkspaces` gives it, by the bot's host's own names. */
export function botWorkspaceFinish(
  finished: ReturnType<typeof finishedBotWorkspaces>,
  worktree: Pick<Worktree, 'id' | 'hostId'>,
  botHostId: string
): { at: number | undefined } | undefined {
  const key = botHostKeyOf(worktree, botHostId)
  return key === undefined ? undefined : finished.get(key)
}

type NamedWorktree = Pick<Worktree, 'displayName' | 'displayNameMode' | 'path' | 'branch'>

/** Agents name a workspace by its folder, so any other set name is a person's. */
export function isPersonNamedWorkspace(worktree: NamedWorktree): boolean {
  const name = worktree.displayName.trim()
  return (
    name !== '' &&
    worktree.displayNameMode !== 'automatic' &&
    name !== getRuntimePathBasename(worktree.path) &&
    name !== worktree.branch.replace(/^refs\/heads\//, '')
  )
}
