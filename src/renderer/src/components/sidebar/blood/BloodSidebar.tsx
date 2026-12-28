import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { unifiedSidebarView, type UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import type { SidebarThread } from '../threads/thread-record'
import { isThreadRunning } from '../threads/unified/thread-archive-rule'
import { OpenThreadMenuItems } from '../threads/unified/OpenThreadMenuItems'
import { UnifiedThreadMenu } from '../threads/unified/UnifiedThreadMenu'
import {
  useUnifiedThreads,
  type UnifiedThreadActions
} from '../threads/unified/unified-threads-store'
import { useThreadListShortcuts } from '../threads/unified/use-thread-list-shortcuts'
import SidebarWorkspaceOptionsMenu from '../worktree-list/controls/SidebarWorkspaceOptionsMenu'
import type { BloodControl } from './blood-paint'
import { BLOOD_EVENT, BLOOD_TOLD, type BloodTold } from './blood-surface'
import { useBloodRows } from './use-blood-rows'
import { useBloodSurface } from './use-blood-surface'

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
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const optionsRef = useRef<HTMLDivElement>(null)
  const [mirror, setMirror] = useState<HTMLDivElement | null>(null)
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  const { shown, steppable, frontKey, answer } = useBloodRows(actions, view)
  useThreadListShortcuts({
    scroller: mirror,
    threads: steppable,
    selectedKey: frontKey,
    open: actions.open
  })

  const onTold = (told: BloodTold): void => {
    if (told.what === BLOOD_TOLD.filter) {
      // The menu's own button opens on press, not on click.
      optionsRef.current
        ?.querySelector('button')
        ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
      return
    }
    answer(told)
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
