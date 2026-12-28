import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslate, useIntlLocale } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { openHeaderCreateComposer } from '@/lib/workspace/creation/header-create-workspace-target'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { unifiedSidebarView, type UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import { PROJECTS_SECTION_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { openWorkspaceCreationComposerWithTourHandoff } from '../../contextual-tours/workspace-creation-tour-handoff'
import type { SidebarThread } from '../threads/thread-record'
import { isThreadRunning } from '../threads/unified/thread-archive-rule'
import { OpenThreadMenuItems } from '../threads/unified/OpenThreadMenuItems'
import { ARCHIVED_GROUP_KEY } from '../threads/unified/unified-thread-rows'
import { UnifiedThreadMenu } from '../threads/unified/UnifiedThreadMenu'
import {
  useUnifiedThreads,
  type UnifiedThreadActions
} from '../threads/unified/unified-threads-store'
import { useListedThreads } from '../threads/unified/use-listed-threads'
import { useThreadListCollapse } from '../threads/unified/use-thread-list-collapse'
import { useThreadListRows } from '../threads/unified/use-thread-list-rows'
import { useThreadListShortcuts } from '../threads/unified/use-thread-list-shortcuts'
import SidebarWorkspaceOptionsMenu from '../worktree-list/controls/SidebarWorkspaceOptionsMenu'
import { buildBloodRows } from './blood-feed'
import type { BloodControl } from './blood-paint'
import { BLOOD_EVENT, BLOOD_TOLD, type BloodTold } from './blood-surface'
import { useBloodSurface } from './use-blood-surface'

const NAME_FONT = '600 13px Geist, sans-serif'
let measuring: CanvasRenderingContext2D | null = null
function measureName(name: string): number {
  measuring ??= document.createElement('canvas').getContext('2d')
  if (!measuring) {
    return 0
  }
  measuring.font = NAME_FONT
  measuring.letterSpacing = '0.01em'
  return measuring.measureText(name).width
}

/** The Unified sidebar drawn by Blood; see blood/FULL-APP.md. */
export default function BloodSidebar(): React.JSX.Element | null {
  const actions = useUnifiedThreads((state) => state.actions)
  const settings = useAppStoreKey('settings')
  const view = useMemo(() => unifiedSidebarView(settings), [settings])
  return actions && view ? <Blood actions={actions} view={view} /> : null
}

type OpenMenu = { thread: SidebarThread; archived: boolean; x: number; y: number }

function Blood({
  actions,
  view
}: {
  actions: UnifiedThreadActions
  view: UnifiedSidebarView
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const optionsRef = useRef<HTMLDivElement>(null)
  const [mirror, setMirror] = useState<HTMLDivElement | null>(null)
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  const list = useListedThreads()
  const { rows, build, frontKey, toggleMore } = useThreadListRows(list, view)
  const collapse = useThreadListCollapse(rows, build)
  const repos = useAppStoreKey('repos')
  const sectionOpen = useAppStoreKey(
    'collapsedGroups',
    (groups) => !groups.has(PROJECTS_SECTION_GROUP_KEY)
  )
  // New text only when a minute passes, so an idle sidebar stays asleep.
  const now = useNowSnapshot(30_000, (time) => Math.floor(time / 60_000) * 60_000)
  const shown = useMemo(
    () =>
      buildBloodRows({
        rows,
        repos,
        view,
        open: sectionOpen,
        frontKey,
        now,
        locale,
        t,
        measureName
      }),
    [rows, repos, view, sectionOpen, frontKey, now, locale, t]
  )

  const steppable = useMemo(
    () =>
      rows.flatMap((row) =>
        row.kind === 'thread' && !row.archived && !row.thread.saved ? [row.thread] : []
      ),
    [rows]
  )
  useThreadListShortcuts({
    scroller: mirror,
    threads: steppable,
    selectedKey: frontKey,
    open: actions.open
  })

  const flippedAt = useRef(-Infinity)
  const flipDone = (thread: SidebarThread, done: boolean): void => {
    const now = performance.now()
    // A second click could hit the next row after this one moves.
    if (now - flippedAt.current < 400) {
      return
    }
    flippedAt.current = now
    if (done) {
      actions.restore(thread.paneKey)
    } else if (
      !isThreadRunning(useAppStore.getState().agentStatusByPaneKey.projection, thread.paneKey)
    ) {
      actions.archive(thread.paneKey)
    }
  }
  const onTold = ({ what, at }: BloodTold): void => {
    const thread = shown.threads[at]
    const header = shown.headers[at]
    switch (what) {
      case BLOOD_TOLD.open:
        return thread ? actions.open(thread) : undefined
      case BLOOD_TOLD.flipDone:
        return thread ? flipDone(thread, shown.feed.threads[at].done) : undefined
      case BLOOD_TOLD.fold:
        return appStoreActions.toggleCollapsedGroup(header.key)
      case BLOOD_TOLD.foldDone:
        return appStoreActions.toggleCollapsedGroup(ARCHIVED_GROUP_KEY)
      case BLOOD_TOLD.foldAll:
        return collapse.toggle?.()
      case BLOOD_TOLD.more:
        return toggleMore(`${header.key}:more`)
      case BLOOD_TOLD.toggleThreads:
        return appStoreActions.toggleCollapsedGroup(PROJECTS_SECTION_GROUP_KEY)
      case BLOOD_TOLD.search:
        return appStoreActions.openModal('worktree-palette')
      case BLOOD_TOLD.new:
        return openWorkspaceCreationComposerWithTourHandoff()
      case BLOOD_TOLD.filter:
        // The menu's own button opens on press, not on click.
        optionsRef.current
          ?.querySelector('button')
          ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
        return undefined
      case BLOOD_TOLD.bell:
        return appStoreActions.setSidebarBody('agents')
      case BLOOD_TOLD.projectNew:
        return header.repo
          ? openHeaderCreateComposer(header.repo, { pinHost: header.pinHost === true })
          : undefined
      default:
        return undefined
    }
  }
  const { controls, handle } = useBloodSurface({ canvasRef, feed: shown.feed, onTold })

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      handle.current?.scroll(event)
    }
    canvas?.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas?.removeEventListener('wheel', onWheel)
  }, [handle])

  const openMenu = (at: number | null, x: number, y: number): void => {
    const thread = at === null ? null : shown.threads[at]
    setMenu(thread && at !== null ? { thread, archived: shown.feed.threads[at].done, x, y } : null)
  }
  const nameOf = ({ name, thread }: BloodControl): string => {
    if (thread === null) {
      // A heading's name starts with the letters of its mark.
      return (
        shown.feed.projects.find((each) => `${each.letters} ${each.name}` === name)?.name ?? name
      )
    }
    const row = shown.feed.threads[thread]
    const { words } = shown.feed
    const state = row?.mark === 'needsYou' || row?.mark === 'failed' ? words[row.mark] : ''
    return row ? [row.title, state, row.workspace, row.time].filter(Boolean).join(', ') : ''
  }

  return (
    <div className="relative min-h-0 flex-1" data-blood-sidebar="">
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute inset-0 size-full"
        onPointerMove={(event) =>
          handle.current?.send(BLOOD_EVENT.move, event.clientX, event.clientY)
        }
        onPointerLeave={() => handle.current?.leave()}
        onPointerDown={(event) => {
          if (event.button === 0) {
            event.currentTarget.setPointerCapture(event.pointerId)
            handle.current?.send(BLOOD_EVENT.down, event.clientX, event.clientY)
          }
        }}
        onPointerUp={(event) => {
          if (event.button === 0) {
            handle.current?.send(BLOOD_EVENT.up, event.clientX, event.clientY)
          }
        }}
        onContextMenu={(event) => {
          event.preventDefault()
          openMenu(
            handle.current?.hit(event.clientX, event.clientY)?.thread ?? null,
            event.clientX,
            event.clientY
          )
        }}
      />
      <div ref={setMirror} className="pointer-events-none absolute inset-0 overflow-hidden">
        {controls.map((control) => (
          <button
            key={control.id}
            type="button"
            aria-label={nameOf(control)}
            aria-current={control.selected || undefined}
            data-thread-target={control.thread === null ? undefined : ''}
            className="absolute rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
            style={{
              left: control.rect[0],
              top: control.rect[1],
              width: control.rect[2],
              height: control.rect[3]
            }}
            onClick={() => handle.current?.press(control)}
            onContextMenu={(event) => {
              event.preventDefault()
              const { left, bottom } = event.currentTarget.getBoundingClientRect()
              openMenu(control.thread, left + 24, bottom)
            }}
          />
        ))}
      </div>
      {/* The app's own options menu, opened from Blood's button and anchored under it. */}
      <div
        ref={optionsRef}
        inert
        className="pointer-events-none absolute top-18 right-8.5 size-6 opacity-0"
      >
        <SidebarWorkspaceOptionsMenu preserveWorkspaceBoardOpen />
      </div>
      {menu ? (
        <BloodThreadMenu
          key={`${menu.thread.paneKey}:${menu.x}:${menu.y}`}
          menu={menu}
          actions={actions}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </div>
  )
}

/** The React row's own menu, opened where the pointer was. */
function BloodThreadMenu({
  menu: { thread, archived, x, y },
  actions,
  onClose
}: {
  menu: OpenMenu
  actions: UnifiedThreadActions
  onClose: () => void
}): React.JSX.Element {
  const anchor = useRef<HTMLSpanElement>(null)
  const running = useAppStoreKey('agentStatusByPaneKey', (status) =>
    isThreadRunning(status.projection, thread.paneKey)
  )
  useLayoutEffect(() => {
    anchor.current?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y })
    )
  }, [x, y])
  return (
    <UnifiedThreadMenu
      thread={thread}
      actions={actions}
      archived={archived}
      archivable={!running}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      openThreadItems={
        thread.saved
          ? undefined
          : (close) => <OpenThreadMenuItems thread={thread} onClose={close} />
      }
    >
      <span ref={anchor} className="fixed size-0" style={{ left: x, top: y }} />
    </UnifiedThreadMenu>
  )
}
