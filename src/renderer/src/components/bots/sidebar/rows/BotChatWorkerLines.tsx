import { AttachedWorktreeCards } from '@/components/sidebar/AttachedWorktreeCards'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import type { Bot } from '#shared/bot-types'
import { botChatFinishedFoldId } from '#shared/bots/chat-tree/bot-chat-tree'
import type { BotSidebarChatView } from '#shared/bots/sidebar/bot-sidebar-tree'
import type { Worktree } from '#shared/worktree/types'
import { BotWorkerPaging, botWorkerPagingIndent } from '../../work/BotWorkerPaging'
import type { BotWorkerLines } from '../../work/use-bot-worker-lines'
import { BotFinishedRow } from './BotFinishedRow'

/** Every worker line under an open chat, the finished ones too while they are listed. */
export function botChatShownLines({
  lines,
  finished
}: BotSidebarChatView<Worktree>): readonly Worktree[] {
  return finished ? [...lines, ...finished.lines] : lines
}

/** The workers under an open chat, and its finished ones behind their count. */
export function BotChatWorkerLines({
  bot,
  view: { chat, lines, paging, steps, finished },
  workerLines,
  started,
  lineageChildrenByParentIdentity,
  onStep,
  onOpen
}: {
  bot: Bot
  view: BotSidebarChatView<Worktree>
  workerLines: BotWorkerLines
  /** The lines its data says a chat of the bot started. */
  started: ReadonlySet<Worktree>
  lineageChildrenByParentIdentity: ReadonlyMap<string, Worktree[]>
  onStep: (chatId: string, steps: number) => void
  onOpen: () => void
}): React.JSX.Element {
  const textLeft = useAppStoreFields(['botSidebarView', 'repos'], (state) =>
    botWorkerPagingIndent(finished ? [...lines, ...finished.all] : lines, state)
  )
  const cards = {
    startedRoots: started,
    lineageChildrenByParentIdentity,
    compactLine: true,
    lineOwnerHostId: bot.hostId,
    ...workerLines,
    onOpen
  }
  return (
    // 18px in from the chat, clear of the line under its icon.
    <div className="ml-3.5 flex flex-col gap-1">
      <AttachedWorktreeCards {...cards} roots={lines} guideGoesOn={finished !== null} />
      {paging || steps > 0 ? (
        <BotWorkerPaging
          lines={lines}
          paging={paging}
          steps={steps}
          onStep={(next) => onStep(chat.chatId, next)}
        />
      ) : null}
      {finished ? (
        <BotFinishedRow
          bot={bot}
          chatId={chat.chatId}
          finished={finished}
          textLeft={textLeft}
          goesOn={finished.lines.some((line) => started.has(line))}
        />
      ) : null}
      {finished?.open ? (
        <>
          <AttachedWorktreeCards {...cards} roots={finished.lines} />
          {finished.paging || finished.steps > 0 ? (
            <BotWorkerPaging
              lines={finished.lines}
              paging={finished.paging}
              steps={finished.steps}
              onStep={(next) => onStep(botChatFinishedFoldId(chat.chatId), next)}
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}
