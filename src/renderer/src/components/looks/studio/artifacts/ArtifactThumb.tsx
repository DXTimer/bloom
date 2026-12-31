import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AppWindow, Image as ImageIcon } from 'lucide-react'
import { classifyRemoteChatImageUrl } from '#shared/native-chat/media/remote-chat-image-url'
import type { NativeChatArtifact } from '#shared/native-chat/artifacts/native-chat-artifact'
import {
  NATIVE_CHAT_VISUAL_FRAME_NAME_PREFIX,
  buildNativeChatVisualDocument,
  newNativeChatVisualChannel
} from '#shared/native-chat/visuals/native-chat-visual-shell'
import { filesystemPathToFileUri } from '#shared/file-links/file-uri-path'
import { useLocalImageSrcResult } from '@/components/editor/document-images/useLocalImageSrc'
import { resolveNativeChatFileLink } from '@/components/native-chat/links/actions/native-chat-file-link'
import {
  NativeChatMarkdownImageOwnerContext,
  nativeChatTranscriptFileLinkContext,
  nativeChatTranscriptFilesContext
} from '@/components/native-chat/media/images/native-chat-markdown-image-owner'
import { useNativeChatImageThumbnail } from '@/components/native-chat/media/images/native-chat-image-thumbnail'
import { observeTranscriptVisibility } from '@/components/native-chat/media/images/native-chat-image-visibility'
import {
  readNativeChatVisual,
  type NativeChatVisualDocument
} from '@/components/native-chat/media/visuals/native-chat-visual-read-client'
import { readNativeChatVisualTheme } from '@/components/native-chat/media/visuals/use-native-chat-visual-theme'
import { chatImageAccess } from '@/lib/files/access/local-file-access'
import { inStillLine, takeArtifactStill } from './artifact-stills'
import { ARTIFACT_PAGE_WIDTH } from './artifact-page-width'
import { useArtifactStill, useStillKey } from './use-artifact-still'
import type { FrontChat } from './use-front-chat'

const IMAGE_ACCESS = chatImageAccess()
const THUMB = { targetWidth: 400, targetHeight: 260, crop: 'cover-top-left' } as const
/** For what comes in after the page itself: fonts and pictures, and what its scripts draw. */
const DRAWN_AFTER_MS = 350
const RUN_AFTER_MS = 1000
const SCRIPTS = /<script\b[\s\S]*?<\/script\s*>/gi
const LOAD_LIMIT_MS = 6000

type ThumbProps = {
  chat: FrontChat
  artifact: NativeChatArtifact
  /** No page runs beside these, so one that needs its scripts may run for its still. */
  mayRun?: boolean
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
  const frame = useRef<HTMLIFrameElement>(null)
  const [zoom, setZoom] = useState<number | null>(null)
  const [srcDoc, setSrcDoc] = useState<string | null>(null)
  const channel = useMemo(() => newNativeChatVisualChannel(), [])
  const done = useRef(onDone)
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
    const limit = setTimeout(() => done.current(), LOAD_LIMIT_MS)
    return () => clearTimeout(limit)
  }, [channel, onDone, page, runs])
  return (
    <div ref={box} className="size-full overflow-hidden">
      {srcDoc && zoom ? (
        <iframe
          ref={frame}
          name={`${NATIVE_CHAT_VISUAL_FRAME_NAME_PREFIX}${channel}`}
          aria-hidden
          tabIndex={-1}
          srcDoc={srcDoc}
          // Never more than the chat allows, and no scripts where the page draws without them.
          sandbox={runs ? 'allow-scripts' : ''}
          referrerPolicy="no-referrer"
          scrolling="no"
          className="pointer-events-none block border-0"
          style={{ zoom, width: '100%', height: '100%' }}
          onLoad={() =>
            setTimeout(
              () => {
                if (frame.current && box.current) {
                  // The pointer passes through the frame, so it has to be hit for the moment of asking.
                  frame.current.style.pointerEvents = 'auto'
                  const taken = takeArtifactStill(frame.current, box.current, {
                    key: stillKey,
                    revision: page.revision
                  })
                  frame.current.style.pointerEvents = ''
                  void taken.finally(() => done.current())
                }
              },
              runs ? RUN_AFTER_MS : DRAWN_AFTER_MS
            )
          }
        />
      ) : null}
    </div>
  )
}

function PageThumb({
  chat,
  artifact,
  near,
  mayRun = false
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
      if (!read.ok || wanted.signal.aborted || (needsScripts(read.document) && !mayRun)) {
        return
      }
      await new Promise<void>((done) => {
        wanted.signal.addEventListener('abort', () => done(), { once: true })
        setDrawing({ document: read.document, done })
      })
      setDrawing(null)
    })
    return () => wanted.abort()
  }, [file, mayRun, missing, near, sessionId, looking, taken, target])
  return (
    <div ref={box} className="relative size-full">
      {still?.url ? (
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
  const src = artifact.kind === 'image' ? artifact.src : ''
  const owner = useContext(NativeChatMarkdownImageOwnerContext)
  const files = nativeChatTranscriptFilesContext(owner)
  const file = classifyRemoteChatImageUrl(src)
    ? null
    : resolveNativeChatFileLink(src, nativeChatTranscriptFileLinkContext(owner))
  const read = useLocalImageSrcResult(
    near && file ? filesystemPathToFileUri(file.absolutePath) : undefined,
    file?.absolutePath ?? '',
    files?.connectionId,
    files,
    IMAGE_ACCESS
  )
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
export function ArtifactThumb({ chat, artifact, mayRun }: ThumbProps): React.JSX.Element {
  const box = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => (box.current ? observeTranscriptVisibility(box.current, setNear) : undefined), [])
  return (
    <span
      ref={box}
      className="relative block size-full overflow-hidden rounded-md bg-muted after:pointer-events-none after:absolute after:inset-0 after:rounded-md after:border after:border-border"
    >
      {artifact.kind === 'page' ? (
        <PageThumb chat={chat} artifact={artifact} near={near} mayRun={mayRun} />
      ) : (
        <ImageThumb artifact={artifact} near={near} />
      )}
    </span>
  )
}
