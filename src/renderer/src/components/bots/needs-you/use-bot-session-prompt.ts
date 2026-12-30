// The approval or question one of a bot's chats waits on, so Needs you can name it. Mounted only for
// the few rows in Needs you.
import { botTarget, type BotOnHost } from '@/lib/bot-hosts'
import { useChatPrompt, type ChatPrompt } from '../../native-chat/prompts/use-chat-prompt'

export function useBotSessionPrompt(bot: BotOnHost, sessionId: string): ChatPrompt {
  return useChatPrompt(botTarget(bot), sessionId)
}
