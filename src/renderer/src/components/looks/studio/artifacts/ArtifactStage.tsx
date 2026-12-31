import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { NativeChatArtifact } from '#shared/native-chat/artifacts/native-chat-artifact'
import { NativeChatMarkdownImage } from '@/components/native-chat/media/images/NativeChatMarkdownImage'
import { NativeChatVisualFrame } from '@/components/native-chat/media/visuals/NativeChatVisualFrame'
import { NativeChatVisualPageDialog } from '@/components/native-chat/media/visuals/NativeChatVisualPageDialog'
import { useNativeChatVisualDocument } from '@/components/native-chat/media/visuals/use-native-chat-visual-document'
import { useTranslate } from '@/i18n/use-translate'
import { ARTIFACT_PAGE_WIDTH } from './artifact-page-width'
import { takeArtifactStill } from './artifact-stills'
import { useArtifactImage } from './use-artifact-image'
import { useStillKey } from './use-artifact-still'
import type { FrontChat } from './use-front-chat'

/** By then a page has drawn itself, its first animation included. */
const STILL_AFTER_MS = 1500

export type ArtifactRead = {
  /** Where a page's file is, once it is read. */
  path: string | null
  /** The file is gone or cannot be read. */
  lost: boolean
}
/** Whether the page stands in the viewer over the whole window. */
type Large = { large: boolean; onLarge: (large: boolean) => void }
type OnRead = (read: ArtifactRead) => void

function Unavailable(): React.JSX.Element {
  const t = useTranslate()
  return (
    <p className="flex h-full min-h-20 items-center justify-center px-3 text-center text-xs text-muted-foreground">
      {t('studio.artifacts.unavailable', 'This one can no longer be shown.')}
    </p>
  )
}

function LivePage({
  chat,
  artifact,
  title,
  onRead,
  large,
  onLarge
}: {
  chat: FrontChat
  artifact: Extract<NativeChatArtifact, { kind: 'page' }>
  title: string
  onRead: OnRead
} & Large): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState<number | null>(null)
  const [retired, setRetired] = useState(false)
  const stillKey = useStillKey(chat, artifact)
  const state = useNativeChatVisualDocument(
    { target: chat.target, sessionId: artifact.sessionId, file: artifact.file },
    true
  )
  const page = state.status === 'ready' ? state.document : null
  const path = page?.path ?? null
  const lost = retired || state.status === 'unavailable'
  useEffect(() => onRead({ path, lost }), [lost, onRead, path])
  useLayoutEffect(() => {
    const element = box.current
    if (!element) {
      return
    }
    const fit = (): void => setZoom(Math.min(1, element.clientWidth / ARTIFACT_PAGE_WIDTH) || null)
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const revision = page?.revision
  const drawn = zoom !== null
  useEffect(() => {
    if (!revision || !drawn) {
      return
    }
    const timer = setTimeout(() => {
      const clip = box.current?.parentElement
      if (clip?.scrollTop === 0) {
        void takeArtifactStill(clip, { key: stillKey, revision })
      }
    }, STILL_AFTER_MS)
    return () => clearTimeout(timer)
  }, [drawn, revision, stillKey])
  if (lost) {
    return <Unavailable />
  }
  return (
    <div ref={box}>
      {page && zoom ? (
        // The margin the chat gives a page, which has none of its own.
        <div className="p-3" style={{ zoom }}>
          <NativeChatVisualFrame
            document={page}
            title={title}
            themeScope={box}
            onRetired={() => setRetired(true)}
            enlargeOn="click"
            onEnlarge={() => onLarge(true)}
          />
          <NativeChatVisualPageDialog
            open={large}
            document={page}
            title={title}
            width={ARTIFACT_PAGE_WIDTH}
            onClose={() => onLarge(false)}
          />
        </div>
      ) : (
        <div className="h-24" />
      )}
    </div>
  )
}

function StillImage({
  artifact,
  title,
  onRead
}: {
  artifact: Extract<NativeChatArtifact, { kind: 'image' }>
  title: string
  onRead: OnRead
}): React.JSX.Element {
  const { lost } = useArtifactImage(artifact, true)
  useEffect(() => onRead({ path: null, lost }), [lost, onRead])
  return lost ? <Unavailable /> : <NativeChatMarkdownImage src={artifact.src} alt={title} />
}

/** The one artifact shown: a page runs here as it does in the chat, and a click enlarges either. */
export function ArtifactStage({
  chat,
  artifact,
  title,
  onRead,
  ...large
}: {
  chat: FrontChat
  artifact: NativeChatArtifact
  title: string
  onRead: OnRead
} & Large): React.JSX.Element {
  return (
    <div
      data-studio-artifact-stage={artifact.kind}
      className="min-h-0 overflow-y-auto overscroll-contain rounded-md bg-background outline -outline-offset-1 outline-border scrollbar-sleek"
    >
      {artifact.kind === 'page' ? (
        <LivePage chat={chat} artifact={artifact} title={title} onRead={onRead} {...large} />
      ) : (
        <StillImage artifact={artifact} title={title} onRead={onRead} />
      )}
    </div>
  )
}
