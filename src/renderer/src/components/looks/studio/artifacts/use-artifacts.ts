import { useEffect, useState } from 'react'
import type { NativeChatArtifact } from '#shared/native-chat/artifacts/native-chat-artifact'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { FrontChat } from './use-front-chat'

export type ArtifactList = {
  revision: string
  /** `bot`: of all chats of the bot this chat belongs to. */
  scope: 'bot' | 'chat'
  artifacts: readonly NativeChatArtifact[]
}

/** An agent's state and its journal are saved apart, so a change is read twice. */
const READ_AFTER_MS = [300, 2500]
const KEPT = 32
const kept = new Map<string, ArtifactList>()

const keyOf = ({ target, sessionId }: FrontChat): string =>
  JSON.stringify([target.kind === 'environment' ? target.environmentId : null, sessionId])

async function readArtifacts(chat: FrontChat): Promise<ArtifactList | null> {
  const key = keyOf(chat)
  const known = kept.get(key)
  const result = await callRuntimeRpc(chat.target, 'agentSession.artifacts', {
    sessionId: chat.sessionId,
    ...(known ? { known: known.revision } : {})
  })
  if ('unchanged' in result) {
    return known ?? null
  }
  kept.delete(key)
  kept.set(key, result)
  if (kept.size > KEPT) {
    kept.delete(kept.keys().next().value!)
  }
  return result
}

/** What the chat, or every chat of its bot, has shown; read again as its agents move on. */
export function useArtifacts(chat: FrontChat | null): ArtifactList | null {
  const key = chat ? keyOf(chat) : null
  const [shown, setShown] = useState<{ key: string; list: ArtifactList } | null>(null)
  const moved = useAppStoreKey('agentStatusByPaneKey', (statuses) => {
    let newest = 0
    for (const status of Object.values(statuses)) {
      if (status.worktreeId === chat?.workspaceId && status.updatedAt > newest) {
        newest = status.updatedAt
      }
    }
    return newest
  })
  useEffect(() => {
    if (!chat || !key) {
      return
    }
    let live = true
    const read = (): void => {
      // An older host has no such list, and a lost one keeps what it last showed.
      void readArtifacts(chat).then(
        (list) => live && list && setShown({ key, list }),
        () => {}
      )
    }
    const timers = (kept.has(key) ? READ_AFTER_MS : [0, ...READ_AFTER_MS]).map((ms) =>
      setTimeout(read, ms)
    )
    return () => {
      live = false
      timers.forEach(clearTimeout)
    }
  }, [chat, key, moved])
  return key === null ? null : shown?.key === key ? shown.list : (kept.get(key) ?? null)
}
