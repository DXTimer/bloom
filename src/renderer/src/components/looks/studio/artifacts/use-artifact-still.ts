import { useEffect, useState, useSyncExternalStore } from 'react'
import type { NativeChatArtifact } from '#shared/native-chat/artifacts/native-chat-artifact'
import { onArtifactStill, readArtifactStill } from './artifact-stills'
import type { FrontChat } from './use-front-chat'

const watchScheme = (changed: () => void): (() => void) => {
  const observer = new MutationObserver(changed)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}
const isDark = (): boolean => document.documentElement.classList.contains('dark')

/** A page wears the app's colours, so light and dark have a still each. */
export function useStillKey(chat: FrontChat, artifact: NativeChatArtifact): string {
  const dark = useSyncExternalStore(watchScheme, isDark)
  return JSON.stringify([
    chat.target.kind === 'environment' ? chat.target.environmentId : null,
    artifact.sessionId,
    artifact.kind === 'page' ? artifact.file : artifact.src,
    dark
  ])
}

export type ShownStill = { url: string | null; width: number }

/** Undefined while it is looked up; null when none was taken yet. */
export function useArtifactStill(key: string, wanted: boolean): ShownStill | null | undefined {
  const [shown, setShown] = useState<{ key: string; still: ShownStill | null }>()
  useEffect(() => {
    if (!wanted) {
      return
    }
    let live = true
    let url: string | null = null
    const read = (): void => {
      void readArtifactStill(key)
        .catch(() => undefined)
        .then((still) => {
          if (live) {
            const before = url
            url = still?.blob ? URL.createObjectURL(still.blob) : null
            setShown({ key, still: still ? { url, width: still.width } : null })
            if (before) {
              URL.revokeObjectURL(before)
            }
          }
        })
    }
    read()
    const stop = onArtifactStill(key, read)
    return () => {
      live = false
      stop()
      if (url) {
        URL.revokeObjectURL(url)
      }
      setShown(undefined)
    }
  }, [key, wanted])
  return shown?.key === key ? shown.still : undefined
}
