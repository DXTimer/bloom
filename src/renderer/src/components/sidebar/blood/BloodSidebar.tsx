import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useWindowLook } from '@/components/looks/use-window-look'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { unifiedSidebarView, type UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import {
  useUnifiedThreads,
  type UnifiedThreadActions
} from '../threads/unified/unified-threads-store'
import { useThreadListShortcuts } from '../threads/unified/use-thread-list-shortcuts'
import { BloodBellMark } from './BloodBellMark'
import { BloodBots, NO_BOT_ROWS, type BloodBotRows, type BloodBotsHandle } from './BloodBots'
import { BloodDialogs } from './BloodDialogs'
import { BloodMenu, type BloodMenuTarget } from './BloodMenu'
import { BloodRings, type BloodRingsHandle } from './BloodRings'
import { useBloodLook } from './blood-look'
import type { BloodControl } from './blood-paint'
import { BLOOD_EVENT, BLOOD_TOLD, type BloodTold } from './blood-surface'
import { useBloodArrowKeys } from './use-blood-arrow-keys'
import { useBloodRows } from './use-blood-rows'
import { useBloodSurface } from './use-blood-surface'

/** The Unified sidebar drawn by Blood; see blood/FULL-APP.md. */
export default function BloodSidebar(): React.JSX.Element | null {
  const actions = useUnifiedThreads((state) => state.actions)
  const settings = useAppStoreKey('settings')
  const view = useMemo(() => unifiedSidebarView(settings), [settings])
  return actions && view ? <Blood actions={actions} view={view} /> : null
}

const ROW_MENU = {
  thread: BLOOD_TOLD.rowMenu,
  project: BLOOD_TOLD.projectMenu,
  bot: BLOOD_TOLD.botMenu,
  line: BLOOD_TOLD.lineMenu
} as const

function Blood({
  actions,
  view
}: {
  actions: UnifiedThreadActions
  view: UnifiedSidebarView
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rings = useRef<BloodRingsHandle | null>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const look = useBloodLook(host)
  const [mirror, setMirror] = useState<HTMLDivElement | null>(null)
  const [menu, setMenu] = useState<BloodMenuTarget | null>(null)
  const bots = useRef<BloodBotsHandle | null>(null)
  const [botRows, setBotRows] = useState<BloodBotRows>(NO_BOT_ROWS)
  const { shown, steppable, frontKey, answer, menuOf, projects } = useBloodRows(actions, view, look)
  useThreadListShortcuts({
    scroller: mirror,
    threads: steppable,
    selectedKey: frontKey,
    open: actions.open
  })

  const t = useTranslate()
  const studio = useWindowLook() === 'studio'
  const feed = useMemo(() => {
    const { words } = shown.feed
    return {
      ...shown.feed,
      bots: botRows.feed,
      words: studio ? { ...words, threads: t('studio.projects', 'Projects') } : words
    }
  }, [shown, botRows, studio, t])
  const openMenu = (told: BloodTold, x: number, y: number): boolean => {
    const subject = bots.current?.menuOf(told) ?? menuOf(told)
    setMenu(subject && { ...subject, x, y })
    return subject !== null
  }
  const onTold = (told: BloodTold): void => {
    if (!openMenu(told, pointer.current.x, pointer.current.y) && !bots.current?.answer(told)) {
      answer(told)
    }
  }
  const { controls, handle } = useBloodSurface({
    canvasRef,
    rings,
    feed,
    pictures: botRows.pictures,
    onTold
  })

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      handle.current?.scroll(event)
    }
    canvas?.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas?.removeEventListener('wheel', onWheel)
  }, [handle])

  const [bell, setBell] = useState<HTMLSpanElement | null>(null)
  const bellId = useId()
  const onKeyDown = useBloodArrowKeys({ mirror, controls, handle, names: feed.words })

  const scrollRows = useCallback(
    (y: number, by: number) => void handle.current?.scrollRows(y, by),
    [handle]
  )

  const openRowMenu = (row: BloodControl['row'] | undefined, x: number, y: number): void => {
    if (row) {
      openMenu({ what: ROW_MENU[row.kind], at: row.at }, x, y)
    }
  }
  const isBell = ({ name, row }: BloodControl): boolean => !row && name === feed.words.bell
  const nameOf = ({ name, row: subject }: BloodControl): string => {
    if (!subject) {
      return name
    }
    if (subject.kind === 'bot') {
      const bot = feed.bots.items[subject.at]
      return bot ? [bot.name, bot.line, bot.age].filter(Boolean).join(', ') : ''
    }
    if (subject.kind === 'line') {
      const line = feed.bots.items.flatMap(({ lines }) => lines)[subject.at]
      return line ? [line.title, line.needs, line.value].filter(Boolean).join(', ') : ''
    }
    if (subject.kind === 'project') {
      return shown.feed.projects[subject.at]?.name ?? ''
    }
    const row = shown.feed.threads[subject.at]
    const { words } = shown.feed
    const state = row?.mark === 'needsYou' || row?.mark === 'failed' ? words[row.mark] : ''
    return row ? [row.title, state, row.workspace, row.time].filter(Boolean).join(', ') : ''
  }

  return (
    <div ref={setHost} className="relative min-h-0 flex-1" data-blood-sidebar="">
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute inset-0 size-full"
        onPointerMove={(event) =>
          handle.current?.send(BLOOD_EVENT.move, event.clientX, event.clientY)
        }
        onPointerLeave={() => handle.current?.leave()}
        onPointerDown={(event) => {
          pointer.current = { x: event.clientX, y: event.clientY }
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
          openRowMenu(
            handle.current?.hit(event.clientX, event.clientY)?.row,
            event.clientX,
            event.clientY
          )
        }}
      />
      <BloodRings ref={rings} />
      <div
        ref={setMirror}
        className="pointer-events-none absolute inset-0 overflow-hidden"
        onKeyDown={onKeyDown}
      >
        {controls.map((control) => (
          <button
            key={control.id}
            type="button"
            data-blood-control={control.id}
            aria-label={nameOf(control)}
            aria-describedby={isBell(control) ? bellId : undefined}
            aria-current={control.selected || undefined}
            data-thread-target={control.row?.kind === 'thread' ? '' : undefined}
            className="absolute rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
            style={{
              left: control.rect[0],
              top: control.rect[1],
              width: control.rect[2],
              height: control.rect[3]
            }}
            onClick={(event) => {
              const { left, bottom } = event.currentTarget.getBoundingClientRect()
              pointer.current = { x: left, y: bottom }
              handle.current?.press(control)
            }}
            onContextMenu={(event) => {
              event.preventDefault()
              const { left, bottom } = event.currentTarget.getBoundingClientRect()
              openRowMenu(control.row, left + 24, bottom)
            }}
          >
            {isBell(control) ? (
              <span ref={setBell} id={bellId} className="absolute inset-0" />
            ) : null}
          </button>
        ))}
      </div>
      <BloodBellMark target={bell} />
      <BloodBots
        ref={bots}
        look={look}
        controls={controls}
        mirror={mirror}
        names={feed.words}
        scrollRows={scrollRows}
        onRows={setBotRows}
      />
      <BloodDialogs projects={projects} />
      {menu ? (
        <BloodMenu
          key={`${menu.kind}:${menu.x}:${menu.y}`}
          target={menu}
          actions={actions}
          projects={projects}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </div>
  )
}
