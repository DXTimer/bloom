import {
  moveTabToGroup,
  moveTabToNewPaneColumn
} from '@/components/tab-bar/pane-actions/tab-move-to-pane-column'
import {
  setBrowserPageBeside,
  setLiveBrowserWindow
} from '@/lib/browser/live-view/live-browser-windows'
import { keepLiveBrowserPageWidth } from '@/lib/browser/live-view/live-browser-page-width'
import { useAppStore } from '@/store'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import type { Tab } from '#shared/workspace-layout/tab-groups/tab-types'

export type LiveBrowserChat = {
  sessionId: string
  tabId: string
  groupId: string | undefined
  worktreeId: string | null
}

type PagePlace = { id: string; workspaceId: string; worktreeId: string }

function browserTab({ workspaceId, worktreeId }: PagePlace): Tab | undefined {
  return useAppStore
    .getState()
    .unifiedTabsByWorktree[worktreeId]?.find(
      (tab) => tab.contentType === 'browser' && tab.entityId === workspaceId
    )
}

const MOVE_WAIT_MS = 3000

/** Main can own the layout and answer later: runs once the tab has left its group, in the same update. */
function onceTabMoved({ id, groupId, worktreeId }: Tab, run: () => void): void {
  const moved = (): boolean =>
    useAppStore
      .getState()
      .unifiedTabsByWorktree[worktreeId]?.some((tab) => tab.id === id && tab.groupId !== groupId) ??
    false
  if (moved()) {
    run()
    return
  }
  const stop = subscribeAppStoreKeys(['unifiedTabsByWorktree'], () => {
    if (moved()) {
      clearTimeout(timer)
      stop()
      run()
    }
  })
  const timer = setTimeout(() => stop(), MOVE_WAIT_MS)
}

/** A page of another workspace has no tab here, and moving it there would load it again. */
export function canPutBeside(chat: LiveBrowserChat, page: PagePlace): boolean {
  return chat.worktreeId === page.worktreeId && browserTab(page) !== undefined
}

/** The page shows in a split of its own, so the chat needs no window for it. */
export function isShownBeside(
  state: Pick<
    ReturnType<typeof useAppStore.getState>,
    'unifiedTabsByWorktree' | 'groupsByWorktree'
  >,
  chat: LiveBrowserChat,
  page: PagePlace
): boolean {
  if (chat.worktreeId !== page.worktreeId) {
    return false
  }
  const tab = state.unifiedTabsByWorktree[page.worktreeId]?.find(
    (each) => each.contentType === 'browser' && each.entityId === page.workspaceId
  )
  return (
    tab !== undefined &&
    tab.groupId !== chat.groupId &&
    state.groupsByWorktree[page.worktreeId]?.find((group) => group.id === tab.groupId)
      ?.activeTabId === tab.id
  )
}

/** Opens the page over its chat. Out of a split it goes back behind the chat's tab first. */
export function showOverChat(chat: LiveBrowserChat, page: PagePlace): void {
  const tab = browserTab(page)
  keepLiveBrowserPageWidth(page.id)
  const open = (): void => {
    setBrowserPageBeside(page.id, null)
    setLiveBrowserWindow(chat.sessionId, { view: 'open', pageId: page.id })
  }
  if (!tab || !chat.groupId || !isShownBeside(useAppStore.getState(), chat, page)) {
    open()
    return
  }
  moveTabToGroup({ worktreeId: page.worktreeId, unifiedTabId: tab.id, groupId: chat.groupId })
  onceTabMoved(tab, () => {
    useAppStore.getState().activateTab(chat.tabId)
    open()
  })
}

/** Puts the page in a split right of its chat, which keeps the keyboard. */
export function putBesideChat(chat: LiveBrowserChat, page: PagePlace): void {
  const tab = browserTab(page)
  if (!tab || !chat.worktreeId) {
    return
  }
  const { worktreeId } = chat
  const keepChat = (): void => {
    if (chat.groupId) {
      useAppStore.getState().focusGroup(worktreeId, chat.groupId)
    }
  }
  setBrowserPageBeside(page.id, chat.sessionId)
  if (tab.groupId === chat.groupId) {
    moveTabToNewPaneColumn({
      worktreeId,
      unifiedTabId: tab.id,
      groupId: tab.groupId,
      direction: 'right'
    })
    onceTabMoved(tab, keepChat)
  } else {
    useAppStore.getState().activateTab(tab.id)
    keepChat()
  }
  setLiveBrowserWindow(chat.sessionId, null)
}
