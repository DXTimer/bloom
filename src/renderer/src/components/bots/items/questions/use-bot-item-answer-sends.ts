// An item's sends from this device, with the uploads they bring to the bot's host: the item page and
// the question's card in chat send through the same one.
import { useMemo } from 'react'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import type { Bot } from '../../../../../../shared/bot-types'
import type { BotItem, BotItemEvent } from '../../../../../../shared/bots/items/bot-items'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import { useBotItemCommentAttachments } from '../comments/use-bot-item-comment-attachments'
import { useBotItemPendingComments } from '../comments/use-bot-item-pending-comments'

export function useBotItemAnswerSends(
  viewBot: Bot,
  item: BotItem,
  events: readonly BotItemEvent[],
  runtimeContext: RuntimeFileOperationArgs | undefined
) {
  const attachTo = useMemo(() => {
    const worktreeId = runtimeContext?.worktreeId
    return worktreeId
      ? { worktreeId, runtimeEnvironmentId: runtimeTargetEnvironmentId(runtimeContext.target) }
      : null
  }, [runtimeContext])
  const { session } = useBotItemCommentAttachments(viewBot, item, attachTo)
  const pending = useBotItemPendingComments(
    viewBot,
    item.uid,
    events,
    session && { ...session, worktreeId: attachTo?.worktreeId }
  )
  return { attachTo, pending }
}
