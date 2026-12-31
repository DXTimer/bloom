import { useEffect, useMemo, useRef, useState } from 'react'
import { AppWindow, Image as ImageIcon } from 'lucide-react'
import type { NativeChatArtifact } from '#shared/native-chat/artifacts/native-chat-artifact'
import {
  NATIVE_CHAT_VISUAL_FRAME_NAME_PREFIX,
  buildNativeChatVisualDocument,
  newNativeChatVisualChannel
} from '#shared/native-chat/visuals/native-chat-visual-shell'
import { useNativeChatImageThumbnail } from '@/components/native-chat/media/images/native-chat-image-thumbnail'
import { observeTranscriptVisibility } from '@/components/native-chat/media/images/native-chat-image-visibility'
import {
  readNativeChatVisual,
  type NativeChatVisualDocument
} from '@/components/native-chat/media/visuals/native-chat-visual-read-client'
import { readNativeChatVisualTheme } from '@/components/native-chat/media/visuals/use-native-chat-visual-theme'
import { drawnFrame, inStillLine, takeArtifactStill } from './artifact-stills'
import { ARTIFACT_PAGE_WIDTH } from './artifact-page-width'
import { useArtifactImage } from './use-artifact-image'
import { useArtifactStill, useStillKey } from './use-artifact-still'
import type { FrontChat } from './use-front-chat'

const THUMB = { targetWidth: 400, targetHeight: 260, crop: 'cover-top-left' } as const
/** For what comes in after the page itself: fonts and pictures, and what its scripts draw. */
const DRAWN_AFTER_MS = 350
const RUN_AFTER_MS = 1000
const SCRIPTS = /<script\b[\s\S]*?<\/script\s*>/gi
const LOAD_LIMIT_MS = 6000
const IDLE_LIMIT_MS = 4000
/** A page can be slow to draw; a blank picture of it is not kept. */
const AGAIN_AFTER_MS = [500, 1000, 2000]
/** Pages that stayed blank, not tried again until Bloom is started again. */
const stayedBlank = new Set<string>()

type ThumbProps = {
  chat: FrontChat
  artifact: NativeChatArtifact
}

/** Beside pictures of this computer no script of the page runs in the chat either. */
const needsScripts = (page: NativeChatVisualDocument): boolean =>
  page.hasLocalImages === false && page.html.search(SCRIPTS) !== -1

function PageDrawing({
  document: page,
  stillKey,
  onDone
}: {
  document: NativeChatVisualDocument
  stillKey: string
  onDone: () => void
}): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState<number | null>(null)
  const [srcDoc, setSrcDoc] = useState<string | null>(null)
  const channel = useMemo(() => newNativeChatVisualChannel(), [])
  const done = useRef(onDone)
  const limit = useRef<ReturnType<typeof setTimeout>>(undefined)
  const runs = needsScripts(page)
  useEffect(() => {
    done.current = onDone
    setZoom((box.current?.clientWidth ?? 0) / ARTIFACT_PAGE_WIDTH || null)
    const built = buildNativeChatVisualDocument({
      html: page.html,
      channel,
      theme: readNativeChatVisualTheme(box.current),
      allowExternalOrigins: page.hasLocalImages === false
    })
    setSrcDoc(runs ? built : built.replace(SCRIPTS, ''))
    limit.current = setTimeout(() => done.current(), LOAD_LIMIT_MS)
    return () => clearTimeout(limit.current)
  }, [channel, onDone, page, runs])
  const take = async (): Promise<void> => {
    clearTimeout(limit.current)
    let result: Awaited<ReturnType<typeof takeArtifactStill>> = 'blank'
    for (const wait of [runs ? RUN_AFTER_MS : DRAWN_AFTER_MS, ...AGAIN_AFTER_MS]) {
      await drawnFrame()
      await new Promise((waited) => setTimeout(waited, wait))
      if (!box.current) {
        return
      }
      result = await takeArtifactStill(box.current, { key: stillKey, revision: page.revision })
      if (result === 'taken') {
        break
      }
    }
    if (result === 'blank') {
      stayedBlank.add(stillKey + page.revision)
    }
    done.current()
  }
  return (
    <div ref={box} className="size-full overflow-hidden bg-background">
      {srcDoc && zoom ? (
        <div className="size-full p-3" style={{ zoom }}>
          <iframe
            name={`${NATIVE_CHAT_VISUAL_FRAME_NAME_PREFIX}${channel}`}
            aria-hidden
            // Nothing in it may take the focus.
            inert
            tabIndex={-1}
            srcDoc={srcDoc}
            // Never more than the chat allows, and no scripts where the page draws without them.
            sandbox={runs ? 'allow-scripts' : ''}
            referrerPolicy="no-referrer"
            scrolling="no"
            className="pointer-events-none block size-full border-0"
            onLoad={() => void take()}
          />
        </div>
      ) : null}
    </div>
  )
}

function PageThumb({
  chat,
  artifact,
  near
}: ThumbProps & { near: boolean }): React.JSX.Element | null {
  const key = useStillKey(chat, artifact)
  const still = useArtifactStill(key, near)
  const [drawing, setDrawing] = useState<{
    document: NativeChatVisualDocument
    done: () => void
  } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const file = artifact.kind === 'page' ? artifact.file : ''
  const { sessionId } = artifact
  const { target } = chat
  const looking = still === undefined
  const missing = still === null
  const taken = still?.width ?? 0
  useEffect(() => {
    // A still from a much smaller place is taken once more.
    const sharp = !missing && taken * 1.5 >= (box.current?.clientWidth ?? 0)
    if (!near || looking || sharp || !window.api.nativeChat.captureFrame) {
      return
    }
    const wanted = new AbortController()
    inStillLine(async () => {
      if (wanted.signal.aborted) {
        return
      }
      const read = await readNativeChatVisual(
        { target, sessionId, file },
        { signal: wanted.signal }
      )
      if (!read.ok || stayedBlank.has(key + read.document.revision)) {
        return
      }
      if (needsScripts(read.document)) {
        await new Promise((idle) => requestIdleCallback(idle, { timeout: IDLE_LIMIT_MS }))
      }
      if (wanted.signal.aborted) {
        return
      }
      await new Promise<void>((done) => {
        wanted.signal.addEventListener('abort', () => done(), { once: true })
        setDrawing({ document: read.document, done })
      })
      setDrawing(null)
    })
    return () => wanted.abort()
  }, [file, key, missing, near, sessionId, looking, taken, target])
  return (
    <div ref={box} className="relative size-full">
      {still ? (
        <img src={still.url} alt="" className="size-full object-cover object-top" />
      ) : drawing ? null : (
        <ThumbIcon page />
      )}
      {drawing ? (
        <div className="absolute inset-0">
          <PageDrawing document={drawing.document} stillKey={key} onDone={drawing.done} />
        </div>
      ) : null}
    </div>
  )
}

function ImageThumb({
  artifact,
  near
}: Pick<ThumbProps, 'artifact'> & { near: boolean }): React.JSX.Element {
  const read = useArtifactImage(artifact, near)
  const thumb = useNativeChatImageThumbnail(read.src, near, THUMB, read.cacheKey)
  return thumb.src && !thumb.blocked ? (
    <img src={thumb.src} alt="" className="size-full object-cover object-top" />
  ) : (
    <ThumbIcon />
  )
}

function ThumbIcon({ page = false }: { page?: boolean }): React.JSX.Element {
  const Icon = page ? AppWindow : ImageIcon
  return (
    <span className="flex size-full items-center justify-center text-muted-foreground">
      <Icon className="size-4" aria-hidden />
    </span>
  )
}

/** A still picture, read or taken only once its place comes near. */
export function ArtifactThumb({ chat, artifact }: ThumbProps): React.JSX.Element {
  const box = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => (box.current ? observeTranscriptVisibility(box.current, setNear) : undefined), [])
  return (
    <span
      ref={box}
      className="relative block size-full overflow-hidden rounded-md bg-muted after:pointer-events-none after:absolute after:inset-0 after:rounded-md after:border after:border-border"
    >
      {artifact.kind === 'page' ? (
        <PageThumb chat={chat} artifact={artifact} near={near} />
      ) : (
        <ImageThumb artifact={artifact} near={near} />
      )}
    </span>
  )
}
