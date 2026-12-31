import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ListedBotsMenu } from '@/components/bots/sidebar/ListedBotsMenu'
import { BotSidebarNewMenu } from '@/components/bots/sidebar/BotSidebarNewMenu'
import { useShallow } from '@/store/shallow'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { getRepoExecutionHostId } from '#shared/execution-host/execution-host'
import type { BloodMenuLine } from '#shared/blood-sidebar/blood-sidebar-window'
import type { SidebarThread } from '../threads/thread-record'
import { OpenThreadMenuItems } from '../threads/unified/OpenThreadMenuItems'
import { isThreadRunning, placeholderTabId } from '../threads/unified/thread-archive-rule'
import type { ThreadListHeader } from '../threads/unified/unified-thread-rows'
import { UnifiedThreadMenu } from '../threads/unified/UnifiedThreadMenu'
import {
  useUnifiedThreads,
  type UnifiedThreadActions
} from '../threads/unified/unified-threads-store'
import SidebarWorkspaceOptionsMenu from '../worktree-list/controls/SidebarWorkspaceOptionsMenu'
import { ProjectGroupHeaderMenu } from '../worktree-list/rows/project-group-header-actions'
import { RepoHeaderMenuScope } from '../worktree-list/rows/repo-header-project-actions'
import { menuElements, readMenuLines, topMenu } from './blood-menu-lines'
import type { BloodProjectTools } from './use-blood-projects'

export type BloodMenuSubject =
  | { kind: 'thread'; thread: SidebarThread; archived: boolean }
  | { kind: 'project'; header: ThreadListHeader }
  | { kind: 'view' }
  /** The bot's own row, kept out of sight, has the menu. */
  | { kind: 'bot'; row: HTMLElement }
  | { kind: 'newBot'; menu: NewBotMenuProps }
  | { kind: 'botOptions'; entries: React.ComponentProps<typeof ListedBotsMenu>['entries'] }
export type BloodMenuTarget = BloodMenuSubject & { x: number; y: number }

/** How Blood's own window shows a menu that stays invisible here. */
export type BloodMenuMirror = {
  show: (lines: BloodMenuLine[]) => void
  /** Set by the menu: acts on a line as a click on it would. */
  pick: React.RefObject<((line: number) => void) | null>
}

type NewBotMenuProps = Omit<React.ComponentProps<typeof BotSidebarNewMenu>, 'open' | 'onOpenChange'>

type Props = {
  target: BloodMenuTarget
  actions: UnifiedThreadActions
  projects: BloodProjectTools
  onClose: () => void
  mirror?: BloodMenuMirror
}

/** The React sidebar's own menus, opened where Blood was clicked. */
export function BloodMenu(props: Props): React.JSX.Element {
  const { target, mirror } = props
  const anchor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const button = anchor.current?.querySelector('button')
    if (button) {
      // A menu's button opens it on press, not on click.
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
      return
    }
    const holder = target.kind === 'bot' ? target.row : anchor.current?.querySelector('span')
    holder?.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        // Zero would read as a key press, which asks for the button's menu.
        clientX: target.x || 1,
        clientY: target.y || 1
      })
    )
  }, [target])
  return (
    <>
      <div
        ref={anchor}
        inert
        className="pointer-events-none fixed z-0 size-0 overflow-hidden opacity-0"
        style={{ left: target.x, top: target.y }}
      >
        <TargetMenu {...props} />
      </div>
      <MenuWatch onClose={props.onClose} mirror={mirror} />
      {mirror ? (
        <style>
          {'[data-radix-popper-content-wrapper]{opacity:0!important;pointer-events:none!important}'}
        </style>
      ) : null}
    </>
  )
}

function TargetMenu({ target, actions, projects }: Props): React.JSX.Element | null {
  const projectGroups = useAppStoreKey('projectGroups')
  if (target.kind === 'view') {
    return <SidebarWorkspaceOptionsMenu preserveWorkspaceBoardOpen />
  }
  if (target.kind === 'bot') {
    return null
  }
  if (target.kind === 'newBot') {
    return <NewBotMenu {...target.menu} />
  }
  if (target.kind === 'botOptions') {
    return <ListedBotsMenu entries={target.entries} />
  }
  if (target.kind === 'thread') {
    return <ThreadMenu thread={target.thread} archived={target.archived} actions={actions} />
  }
  const { repo, projectGroup, hostRepos, label } = target.header
  const { dialogs } = projects
  return projectGroup && !repo ? (
    <ProjectGroupHeaderMenu
      groupId={projectGroup.id}
      hostId={getRepoExecutionHostId(projectGroup)}
      label={label}
      projectGroup={projectGroup.parentPath ? projectGroup : null}
      onRefreshProjectGroup={(group) => void dialogs.handleRefreshProjectGroup(group)}
      onRename={dialogs.handleRenameProjectGroup}
      onDelete={dialogs.handleDeleteProjectGroup}
    />
  ) : (
    <RepoHeaderMenuScope
      repo={repo ?? null}
      hostRepos={hostRepos}
      label={label}
      projectGroups={projectGroups}
      actions={projects.actions}
    >
      <span />
    </RepoHeaderMenuScope>
  )
}

function NewBotMenu(props: NewBotMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return <BotSidebarNewMenu {...props} open={open} onOpenChange={setOpen} />
}

function ThreadMenu({
  thread,
  archived,
  actions
}: {
  thread: SidebarThread
  archived: boolean
  actions: UnifiedThreadActions
}): React.JSX.Element {
  const running = useAppStoreKey('agentStatusByPaneKey', (status) =>
    isThreadRunning(status.projection, thread.paneKey)
  )
  const { paneKey } = thread
  const { pane, snoozed, bound } = useUnifiedThreads(
    useShallow((state) => {
      const record = state.records.get(paneKey)
      return {
        pane: state.threadPanes.get(paneKey),
        snoozed: (record ?? thread.saved)?.snoozedUntil !== undefined,
        bound: !placeholderTabId(paneKey) && !(record?.tabOnly && !record.boundPane)
      }
    })
  )
  const closing = pane === 'closing' || Boolean(thread.saved?.pendingClose)
  const busy = !archived && (running || pane === 'waiting' || Boolean(thread.waitingWorkers))
  const snoozable =
    (archived || pane !== undefined || thread.saved !== undefined) && !closing && bound
  return (
    <UnifiedThreadMenu
      thread={thread}
      actions={actions}
      archived={archived}
      doneDisabled={closing ? 'closing' : busy ? 'running' : undefined}
      snooze={
        thread.plainTerminal
          ? undefined
          : snoozed
            ? 'snoozed'
            : snoozable
              ? 'available'
              : 'unavailable'
      }
      openThreadItems={thread.saved ? undefined : <OpenThreadMenuItems thread={thread} />}
    >
      <span />
    </UnifiedThreadMenu>
  )
}

const OPENS_WITHIN_MS = 4000

/** Reports the menu's lines as they change, and its end. */
function MenuWatch({ onClose, mirror }: Pick<Props, 'onClose' | 'mirror'>): null {
  const latest = useRef({ onClose, mirror })
  useLayoutEffect(() => {
    latest.current = { onClose, mirror }
  })
  useEffect(() => {
    const focused = document.activeElement
    let shown = ''
    let opened = false
    const read = (): void => {
      const menu = topMenu()
      if (!menu) {
        if (opened) {
          latest.current.onClose()
        }
        return
      }
      opened = true
      const lines = readMenuLines(menu)
      const text = JSON.stringify(lines)
      if (lines.length > 0 && text !== shown) {
        shown = text
        latest.current.mirror?.show(lines)
      }
    }
    const observer = new MutationObserver(read)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true })
    const never = setTimeout(() => {
      if (!opened) {
        latest.current.onClose()
      }
    }, OPENS_WITHIN_MS)
    const pick = latest.current.mirror?.pick
    if (pick) {
      pick.current = (line) => {
        const menu = topMenu()
        const element = menu && menuElements(menu)[line]
        element?.click()
      }
    }
    read()
    return () => {
      observer.disconnect()
      clearTimeout(never)
      if (pick) {
        pick.current = null
      }
      // The menu took the focus from the terminal, and its own anchor cannot take it back.
      if (document.activeElement === document.body && focused instanceof HTMLElement) {
        focused.focus({ preventScroll: true })
      }
    }
  }, [])
  return null
}
