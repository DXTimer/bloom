import { useMemo } from 'react'
import { isServerOff } from '@/components/bots/answer-card/worker-server'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { isTuiAgent } from '#shared/agent-launch/catalog/tui-agent-config'
import type { BotChatTreeChat } from '#shared/bots/chat-tree/bot-chat-tree'
import { parseExecutionHostId, type ExecutionHostId } from '#shared/execution-host/execution-host'
import type { Worktree } from '#shared/worktree/types'

/** One that only says where the work is; its server's own row takes its place once it answers. */
function lineOf(
  id: string,
  hostId: ExecutionHostId,
  environmentId: string,
  title: string,
  agent?: string
): Worktree {
  return {
    id,
    repoId: id.split('::')[0] ?? '',
    hostId,
    runtimeOwnerEnvironmentId: environmentId,
    displayName: title,
    ...(isTuiAgent(agent) ? { createdWithAgent: agent } : {}),
    displayNameMode: 'automatic',
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt: 0,
    path: id.split('::')[1] ?? '',
    head: '',
    branch: '',
    isBare: false,
    isMainWorktree: false
  }
}

/** The lines of running workers whose server has not answered since this start, so that it never named
 *  their workspaces: the bot's own record still lists them, as the running list and the items do. */
export function useUnreachedWorkerLines(
  chats: readonly BotChatTreeChat[],
  listed: readonly Worktree[]
): readonly Worktree[] {
  const statuses = useRuntimeStatusByEnvironmentId()
  // Text, so the lines stay the same ones while nothing about them changed.
  const missing = JSON.stringify(
    chats.flatMap(({ running }) =>
      running.flatMap(({ worktreeId, hostId, title, agent }) => {
        const host = parseExecutionHostId(hostId)
        return worktreeId &&
          host?.kind === 'runtime' &&
          isServerOff(statuses.get(host.environmentId)) &&
          !listed.some((line) => line.id === worktreeId && line.hostId === host.id)
          ? [[worktreeId, host.id, host.environmentId, title, agent] as const]
          : []
      })
    )
  )
  return useMemo(() => {
    const workers: Parameters<typeof lineOf>[] = JSON.parse(missing)
    return [...new Map(workers.map((worker) => [worker[0], lineOf(...worker)])).values()]
  }, [missing])
}
