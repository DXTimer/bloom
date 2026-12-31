import { useCallback, useLayoutEffect, useSyncExternalStore } from 'react'
import type { NativeChatContextUsageSummary } from '../../../../../shared/native-chat/native-chat-context-usage-summary'

const MAX_CHATS = 20

/** What the ring of each chat last showed, for a chat whose message box another tab covers. */
const shown = new Map<string, NativeChatContextUsageSummary>()
const listeners = new Set<() => void>()

function publish(sessionId: string, usage: NativeChatContextUsageSummary | null): void {
  if ((shown.get(sessionId) ?? null) === usage) {
    return
  }
  shown.delete(sessionId)
  if (usage) {
    shown.set(sessionId, usage)
    const [oldest] = shown.keys()
    if (shown.size > MAX_CHATS && oldest !== undefined) {
      shown.delete(oldest)
    }
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePublishNativeChatContextUsage(
  sessionId: string | undefined,
  usage: NativeChatContextUsageSummary | null
): void {
  useLayoutEffect(() => {
    if (sessionId) {
      publish(sessionId, usage)
    }
  }, [sessionId, usage])
}

export function useShownNativeChatContextUsage(
  sessionId: string | undefined
): NativeChatContextUsageSummary | null {
  const read = useCallback(() => (sessionId ? (shown.get(sessionId) ?? null) : null), [sessionId])
  return useSyncExternalStore(subscribe, read)
}
