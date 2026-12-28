// The real unified sidebar on made-up threads, for the speed test. ?n=THREADS&working=K&more=1
// F9 changes one thread's status, F8 opens every "Show more".
import './style.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { getDefaultSettings } from '#shared/orca-profiles/constants'
import { mascotAvatar, type BotMascotId } from '#shared/bot-avatar'
import type { Bot } from '#shared/bot-types'
import { BOTS_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { worktreeWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SidebarBotsSection } from '@/components/bots/sidebar/SidebarBotsSection'
import SidebarHeader from '@/components/sidebar/chrome/SidebarHeader'
import SidebarNav from '@/components/sidebar/chrome/SidebarNav'
import { SidebarBotsSplit, SidebarProjectsListSlot } from '@/components/sidebar/SidebarBotsSplit'
import { SidebarContentViewport } from '@/components/sidebar/SidebarContentViewport'
import UnifiedThreadList from '@/components/sidebar/threads/unified/UnifiedThreadList'
import {
  NO_UNIFIED_THREADS,
  useUnifiedThreads
} from '@/components/sidebar/threads/unified/unified-threads-store'
import type { SidebarThread } from '@/components/sidebar/threads/thread-record'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { stubBots } from '@/component-fixtures/fixture-bots'
import { subscribeThroughCall } from '@/component-fixtures/fixture-runtime-subscribe'
import { applyDocumentTheme } from '@/app-shell/appearance/document-theme'
import { I18nProvider } from '@/i18n/I18nProvider'
import { useAppStore } from '@/store'
import { installWebPreloadApi } from '@/web/web-preload-api'
import { makeData, projectCount, withStatus } from './data'

const params = new URLSearchParams(location.search)
const count = Number(params.get('n') ?? 10)
const working = Number(params.get('working') ?? 0)

const bot = (id: string, name: string, mascot: BotMascotId): Bot => ({
  id,
  name,
  hostId: 'local',
  folder: id,
  folderWorkspaceId: `fw-${id}`,
  agent: 'claude',
  avatar: mascotAvatar(mascot),
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: `chat-${id}`,
  createdAt: 1,
  updatedAt: 1
})
const BOTS = [
  bot('disk', 'Disk Space', 'D1'),
  bot('triage', 'Triage bot', 'K2'),
  bot('release', 'Release manager', 'H1')
]

function Sidebar(): React.JSX.Element {
  const [collapseTarget, setCollapseTarget] = useState<HTMLDivElement | null>(null)
  return (
    <SidebarContentViewport>
      <SidebarNav />
      <SidebarBotsSplit projectsCollapsed={false}>
        <SidebarBotsSection onOpenBot={() => {}} />
      </SidebarBotsSplit>
      <SidebarHeader
        collapsible
        onWorkspaceBoardMenuOpenChange={() => {}}
        projectsCollapseTarget={setCollapseTarget}
      />
      <SidebarProjectsListSlot botsShown collapsed={false}>
        <UnifiedThreadList collapseTarget={collapseTarget} />
      </SidebarProjectsListSlot>
    </SidebarContentViewport>
  )
}

installWebPreloadApi()
Reflect.deleteProperty(window, '__ORCA_WEB_CLIENT__')
stubBots(BOTS)
Reflect.set(window.api.runtime, 'subscribe', subscribeThroughCall)
const data = makeData(count, working)

/** Puts a thread in front the way an opened terminal tab does, and marks it read. */
function open(thread: SidebarThread): void {
  const worktreeId = thread.worktree.id
  const id = thread.tab.id
  useAppStore.setState({
    activeWorktreeId: worktreeId,
    activeWorkspaceKey: worktreeWorkspaceKey(worktreeId),
    activeGroupIdByWorktree: { [worktreeId]: 'group' },
    groupsByWorktree: {
      [worktreeId]: [{ id: 'group', worktreeId, activeTabId: id, tabOrder: [id] }]
    },
    unifiedTabsByWorktree: {
      [worktreeId]: [
        {
          id,
          entityId: id,
          groupId: 'group',
          worktreeId,
          contentType: 'terminal',
          label: '',
          customLabel: null,
          color: null,
          sortOrder: 0,
          createdAt: 0
        }
      ]
    }
  })
  if (thread.unread) {
    useUnifiedThreads.setState(({ threads }) => ({
      threads: threads.map((each) =>
        each.paneKey === thread.paneKey ? { ...each, unread: false } : each
      )
    }))
  }
}

useAppStore.setState({
  repos: data.repos,
  worktreesByRepo: data.worktreesByRepo,
  folderWorkspaces: BOTS.map((owner) =>
    makeFolderWorkspace({
      id: owner.folderWorkspaceId,
      projectGroupId: 'bots',
      name: owner.name,
      folderPath: `/home/me/.orca/bots/${owner.folder}`
    })
  ),
  collapsedGroups: new Set([BOTS_GROUP_KEY]),
  activeView: 'terminal',
  sidebarBody: 'workspaces',
  settings: {
    ...getDefaultSettings('/home/test'),
    theme: 'dark',
    experimentalUnifiedSidebar: true,
    unifiedSidebarView: { workspaces: false, threadRows: 'compact' }
  }
})
useUnifiedThreads.setState({
  ...NO_UNIFIED_THREADS,
  actions: { open, archive: () => {}, restore: () => {}, remove: () => {} },
  threadPanes: new Set(data.threads.map((thread) => thread.paneKey)),
  threads: data.threads,
  closed: data.closed,
  archived: data.archived
})
applyDocumentTheme('dark', { disableTransitions: false })

/** Project 0's second thread goes between failed and an unread finish; neither moves the row. */
const flipId = `t${projectCount(count)}`
let failed = true
function flipStatus(): void {
  failed = !failed
  useUnifiedThreads.setState(({ threads }) => ({
    threads: threads.map((thread) =>
      thread.tab.id === flipId ? withStatus(thread, failed ? 'failed' : 'done', !failed) : thread
    )
  }))
}

const frame = () => new Promise((done) => requestAnimationFrame(done))
async function openEveryMore(): Promise<void> {
  const list = document.querySelector('[data-unified-thread-list]')
  if (!list) {
    return
  }
  // Rows past the view are not mounted, so walk the list.
  for (let at = 0; at < list.scrollHeight; at += 300) {
    list.scrollTop = at
    await frame()
    await frame()
    for (const button of list.querySelectorAll<HTMLElement>('button[aria-expanded="false"]')) {
      if (button.textContent === 'Show more') {
        button.click()
      }
    }
    await frame()
  }
  list.scrollTop = 0
  document.title = 'speed-a-open'
}
window.addEventListener('keydown', (event) => {
  if (event.key === 'F9') {
    flipStatus()
  } else if (event.key === 'F8') {
    void openEveryMore()
  }
})

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <I18nProvider>
      <TooltipProvider>
        <ConfirmationDialogProvider>
          <div
            className="flex h-140 flex-col overflow-hidden bg-worktree-sidebar text-worktree-sidebar-foreground"
            style={{ width: 280 }}
          >
            <Sidebar />
          </div>
        </ConfirmationDialogProvider>
      </TooltipProvider>
    </I18nProvider>
  )
}
