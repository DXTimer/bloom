import type { NativeChatArtifact } from '#shared/native-chat/artifacts/native-chat-artifact'
import { openNativeChatVisualFile } from '@/components/native-chat/media/visuals/NativeChatInlineVisual'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { targetBotLinkItem } from '@/lib/agent-session/open/bot-link-item-target'
import type { FrontChat } from './use-front-chat'

/** As the open button on the page in the chat does. */
export function openArtifactPage(chat: FrontChat, sessionId: string, path: string): void {
  const { target, workspaceId, tabId } = chat
  openNativeChatVisualFile({ target, sessionId, worktreeId: workspaceId, tabId }, path)
}

/** Brings the chat to the front at the message; its own history jump finds one far back. */
export function showArtifactInChat(chat: FrontChat, artifact: NativeChatArtifact): void {
  const { sessionId, itemId } = artifact
  targetBotLinkItem(sessionId, itemId)
  void activateAiVaultStructuredSession(
    { structuredSession: { sessionId, workspaceId: chat.workspaceId } },
    undefined,
    chat.target
  )
}
