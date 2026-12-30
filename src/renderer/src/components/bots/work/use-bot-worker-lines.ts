import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  BotChatTreeRead,
  BotChatTreeWorker
} from '../../../../../shared/bots/chat-tree/bot-chat-tree'
import {
  botWorkerTasks,
  isBotWorkspaceFinished,
  type BotWorkerTaskOf
} from '../../../../../shared/bots/work/bot-worker-title'

/** What the worker lines under a bot's chats say, as `AttachedWorktreeCards` takes it. */
export type BotWorkerLines = {
  lineNotes: ReadonlyMap<string, string>
  lineTaskOf: BotWorkerTaskOf
  /** Its worker is finished, not only between two turns. */
  lineDoneOf: (worktree: Parameters<BotWorkerTaskOf>[0]) => boolean
}

export function useBotWorkerLines(
  notes: ReadonlyMap<string, BotChatTreeWorker['note']>,
  tasks: BotChatTreeRead['workspaceTasks'],
  finished: ReadonlySet<string>,
  botHostId: string
): BotWorkerLines {
  const t = useTranslate()
  return useMemo(() => {
    const lineNotes = new Map<string, string>()
    for (const [worktreeId, note] of notes) {
      lineNotes.set(
        worktreeId,
        note === 'handed-over'
          ? t('bots.chats.handedOverInline', 'handed over')
          : t('bots.chats.fromClosedChatInline', 'from closed chat')
      )
    }
    const lineTaskOf = botWorkerTasks(tasks, botHostId)
    return {
      lineNotes,
      lineTaskOf,
      lineDoneOf: (worktree) =>
        lineTaskOf(worktree)?.done === true || isBotWorkspaceFinished(finished, worktree, botHostId)
    }
  }, [notes, tasks, finished, botHostId, t])
}
