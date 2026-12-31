import { useEffect, useMemo, useRef } from 'react'
import {
  setLiveBrowserWindow,
  useLiveBrowserWindow
} from '@/lib/browser/live-view/live-browser-windows'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import type { NativeChatStructuredViewProps } from '../native-chat/native-chat-view-types'
import { LiveBrowserActionBar } from './LiveBrowserActionBar'
import { LiveBrowserWindow } from './LiveBrowserWindow'
import {
  canPutBeside,
  isShownBeside,
  putBesideChat,
  showOverChat,
  type LiveBrowserChat
} from './live-browser-placement'
import { liveBrowserWindowId } from './live-browser-window-focus'
import { useChatLiveBrowserPages, type ChatLiveBrowserPage } from './use-chat-live-browser-pages'
import { useLiveBrowserAgent } from './use-live-browser-agent'

type PaneProps = Pick<
  NativeChatStructuredViewProps,
  'tabId' | 'groupId' | 'sessionId' | 'target' | 'isVisible'
>

/** The window over this chat, while it is open and the page is not in a split. */
export function ChatLiveBrowserWindow({
  pane,
  worktreeId,
  onStop
}: {
  pane: PaneProps
  worktreeId: string | null
  /** The chat's own Stop; absent while its agent has no turn. */
  onStop: (() => void) | undefined
}): React.JSX.Element | null {
  const { sessionId, tabId, groupId, isVisible } = pane
  const state = useLiveBrowserWindow(sessionId)
  const open = isVisible && state?.view === 'open'
  const pages = useChatLiveBrowserPages(sessionId, open)
  const shown = open ? pages.find((page) => page.pageId === state.pageId) : undefined
  const chat = useMemo<LiveBrowserChat>(
    () => ({ sessionId, tabId, groupId, worktreeId }),
    [sessionId, tabId, groupId, worktreeId]
  )
  const beside = useAppStoreFields(
    ['unifiedTabsByWorktree', 'groupsByWorktree'],
    (store) => shown !== undefined && isShownBeside(store, chat, shown.page)
  )
  // The person opened the page's own tab in a split; the window would only be empty.
  useEffect(() => {
    if (beside) {
      setLiveBrowserWindow(sessionId, null)
    }
  }, [beside, sessionId])
  return shown && !beside ? (
    <OpenWindow pane={pane} chat={chat} shown={shown} pages={pages} onStop={onStop} />
  ) : null
}

function OpenWindow({
  pane,
  chat,
  shown,
  pages,
  onStop
}: {
  pane: PaneProps
  chat: LiveBrowserChat
  shown: ChatLiveBrowserPage
  pages: readonly ChatLiveBrowserPage[]
  onStop: (() => void) | undefined
}): React.JSX.Element {
  const { sessionId, target } = pane
  const marker = useRef<HTMLSpanElement>(null)
  const { working, stop } = useLiveBrowserAgent(shown, target, { sessionId, onStop })
  const used = pages.filter((page) => page.live || page.held || page.pageId === shown.pageId)
  const leave = (view: 'small' | null, refocus: boolean): void => {
    // The label can appear only now, so it is looked for once it is drawn.
    const root = marker.current?.closest('[data-native-chat-root]')
    setLiveBrowserWindow(sessionId, view && { view, pageId: shown.pageId })
    if (refocus) {
      requestAnimationFrame(() =>
        root
          ?.querySelector<HTMLElement>('[data-live-browser-label]')
          ?.focus({ preventScroll: true })
      )
    }
  }
  return (
    <>
      <span ref={marker} hidden />
      <LiveBrowserWindow
        id={liveBrowserWindowId(sessionId)}
        sessionId={sessionId}
        shown={shown}
        pages={used}
        canPutBeside={canPutBeside(chat, shown.page)}
        onChoose={(pageId) => {
          const next = pages.find((page) => page.pageId === pageId)
          if (next) {
            showOverChat(chat, next.page)
          }
        }}
        onBeside={() => putBesideChat(chat, shown.page)}
        onSmall={(refocus) => leave('small', refocus)}
        onClose={(refocus) => leave(null, refocus)}
        actions={
          <LiveBrowserActionBar
            key={shown.pageId}
            pageId={shown.pageId}
            live={shown}
            working={working}
            onStop={stop}
          />
        }
      />
    </>
  )
}
