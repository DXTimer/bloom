import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/class-names'
import { threadAgentStateLabel } from '@/components/activity/threads/activity-thread-presentation'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { unifiedSidebarView, type UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import {
  useUnifiedThreads,
  type UnifiedThreadActions
} from '../threads/unified/unified-threads-store'
import { useThreadListShortcuts } from '../threads/unified/use-thread-list-shortcuts'
import { isInAnswerCard } from '@/components/bots/answer-card/answer-card'
import { BloodBellMark } from './BloodBellMark'
import { BloodBots, type BloodBotsHandle } from './BloodBots'
import { BloodCards, type BloodCardsHandle } from './BloodCards'
import { BloodDialogs } from './BloodDialogs'
import { BloodMenu, type BloodMenuTarget } from './BloodMenu'
import { BloodRings, type BloodRingsHandle } from './BloodRings'
import { useBloodLook } from './blood-look'
import type { BloodControl } from './blood-paint'
import { NO_BOT_ROWS, type BloodBotRows } from './bot-facts-feed'
import { useBloodReviewPictures, useBloodVisibleReviews } from './blood-review'
import { BLOOD_EVENT, BLOOD_TOLD, type BloodTold } from './blood-surface'
import { useBloodArrowKeys } from './use-blood-arrow-keys'
import { measureName, useBloodRows } from './use-blood-rows'
import { useBloodSessions } from './use-blood-sessions'
import { useBloodSurface } from './use-blood-surface'

/** The Unified sidebar drawn by Blood; see blood/FULL-APP.md. `covered`: another view shows in its place. */
export default function BloodSidebar({ covered }: { covered: boolean }): React.JSX.Element | null {
  const actions = useUnifiedThreads((state) => state.actions)
  const settings = useAppStoreKey('settings')
  const view = useMemo(() => unifiedSidebarView(settings), [settings])
  return actions && view ? <Blood actions={actions} view={view} covered={covered} /> : null
}

/** Where the texts of the rows start, behind their signs. */
const SIGN_END = 40

const ROW_MENU = {
  thread: BLOOD_TOLD.rowMenu,
  project: BLOOD_TOLD.projectMenu,
  bot: BLOOD_TOLD.botMenu,
  line: BLOOD_TOLD.lineMenu
} as const

/** The list's keys, which are free while another view shows. */
function ListShortcuts(props: Parameters<typeof useThreadListShortcuts>[0]): null {
  useThreadListShortcuts(props)
  return null
}

function Blood({
  actions,
  view,
  covered
}: {
  actions: UnifiedThreadActions
  view: UnifiedSidebarView
  covered: boolean
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rings = useRef<BloodRingsHandle | null>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const look = useBloodLook(host)
  const [mirror, setMirror] = useState<HTMLDivElement | null>(null)
  const [menu, setMenu] = useState<BloodMenuTarget | null>(null)
  const bots = useRef<BloodBotsHandle | null>(null)
  const [dragging, setDragging] = useState(false)
  const [botRows, setBotRows] = useState<BloodBotRows>(NO_BOT_ROWS)
  const cards = useRef<BloodCardsHandle | null>(null)
  const {
    shown,
    steppable,
    frontKey,
    answer,
    menuOf,
    projects,
    cards: subjects
  } = useBloodRows(actions, view, look)

  const sessions = useBloodSessions(actions)
  // For the least height in studio.css.
  useLayoutEffect(
    () => host?.style.setProperty('--blood-sessions', `${sessions.height}px`),
    [host, sessions.height]
  )

  const [bell, setBell] = useState({ attention: 0, summary: '' })
  const onBell = useCallback(
    (attention: number, summary: string) => setBell({ attention, summary }),
    []
  )

  const t = useTranslate()
  const feed = useMemo(() => {
    const words = { ...shown.feed.words, threads: t('studio.projects', 'Projects') }
    const wide = (title: string): number => Math.ceil(measureName(title, 12))
    return {
      ...shown.feed,
      titles: {
        bots: wide(words.bots),
        sessions: wide(words.sessions),
        threads: wide(words.threads)
      },
      bots: botRows.feed,
      sessions: sessions.feed,
      attention: bell.attention > 0 ? String(bell.attention) : '',
      words
    }
  }, [shown, botRows, sessions.feed, bell.attention, t])
  const openMenu = (told: BloodTold, x: number, y: number): boolean => {
    const subject = bots.current?.menuOf(told) ?? menuOf(told)
    if (subject) {
      cards.current?.dismiss()
    }
    setMenu(subject && { ...subject, x, y })
    return subject !== null
  }
  const onTold = (told: BloodTold): void => {
    if (
      !sessions.answer(told) &&
      !openMenu(told, pointer.current.x, pointer.current.y) &&
      !bots.current?.answer(told)
    ) {
      answer(told)
    }
  }
  const reviewPictures = useBloodReviewPictures(shown.reviewIds)
  const pictures = useMemo(() => {
    if (reviewPictures.size === 0) {
      return botRows.pictures
    }
    const merged = new Map(botRows.pictures)
    reviewPictures.forEach((image, id) => merged.set(id, image))
    return merged
  }, [botRows.pictures, reviewPictures])
  const { controls, handle } = useBloodSurface({
    canvasRef,
    rings,
    feed,
    pictures,
    onTold
  })
  useBloodVisibleReviews(view.reviews, controls, shown.threads)

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      cards.current?.dismiss()
      handle.current?.scroll(event)
    }
    canvas?.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas?.removeEventListener('wheel', onWheel)
  }, [handle])

  const bellId = useId()
  const onKeyDown = useBloodArrowKeys({ mirror, controls, handle, names: feed.words })

  const scrollRows = useCallback(
    (y: number, by: number) => void handle.current?.scrollRows(y, by),
    [handle]
  )

  const onDrag = useCallback(
    (now: boolean): void => {
      setDragging(now)
      if (now) {
        // The press became a drag, so it must not end as a click.
        cards.current?.dismiss(true)
        handle.current?.leave()
        handle.current?.send(BLOOD_EVENT.up, -1, -1)
      }
    },
    [handle]
  )
  const openRowMenu = (row: BloodControl['row'] | undefined, x: number, y: number): void => {
    if (row && row.kind !== 'session') {
      openMenu({ what: ROW_MENU[row.kind], at: row.at }, x, y)
    }
  }
  const lineAt = (at: number) => feed.bots.items.flatMap(({ lines }) => lines)[at]
  const isBell = ({ name, row }: BloodControl): boolean => !row && name === feed.words.bell
  /** What these buttons fold, besides the arrows with a name of their own. */
  const foldOf = ({ name, row }: BloodControl): boolean | undefined => {
    if (!row) {
      const done = feed.rows.find((each) => each.kind === 'done')
      if (done && name.startsWith(`${feed.words.done} `)) {
        // Its name ends with how many there are.
        return !done.folded
      }
      return name === feed.words.bots
        ? feed.bots.open
        : name === feed.words.sessions
          ? feed.sessions.open
          : name === feed.words.threads
            ? feed.open
            : undefined
    }
    if (row.kind === 'project') {
      const heading = feed.rows.find((each) => each.kind === 'heading' && each.at === row.at)
      return heading?.kind === 'heading' ? !heading.folded : undefined
    }
    if (row.kind === 'line') {
      const line = lineAt(row.at)
      return line?.is === 'fold' ? line.open : undefined
    }
    const item = row.kind === 'bot' ? feed.bots.items[row.at] : undefined
    return item && item.kind !== 'bot' ? item.open : undefined
  }
  const needsYou = (count: string): string => count && `${feed.words.needsYou}: ${count}`
  /** A folded project's sign in words. */
  const headingState = (at: number): string => {
    const heading = feed.rows.find((each) => each.kind === 'heading' && each.at === at)
    return heading?.kind === 'heading' && heading.folded && heading.mark
      ? {
          working: t('dashboardPopout.bucket.working', 'Working'),
          needsYou: feed.words.needsYou,
          failed: feed.words.failed,
          done: feed.words.done
        }[heading.mark]
      : ''
  }
  const nameOf = ({ name, row: subject }: BloodControl): string => {
    if (!subject) {
      return name
    }
    if (subject.kind === 'bot') {
      const bot = feed.bots.items[subject.at]
      return bot
        ? [bot.name, bot.line, needsYou(bot.needs), bot.age].filter(Boolean).join(', ')
        : ''
    }
    if (subject.kind === 'line') {
      const line = lineAt(subject.at)
      return line
        ? [line.title, line.state, needsYou(line.needs), line.value].filter(Boolean).join(', ')
        : ''
    }
    if (subject.kind === 'session') {
      const session = feed.sessions.items[subject.at]
      return session
        ? [session.title, sessions.stateOf(subject.at), session.time].filter(Boolean).join(', ')
        : ''
    }
    if (subject.kind === 'project') {
      return [shown.feed.projects[subject.at]?.name, headingState(subject.at)]
        .filter(Boolean)
        .join(', ')
    }
    const row = shown.feed.threads[subject.at]
    const thread = shown.threads[subject.at]
    const state = row?.mark && thread ? threadAgentStateLabel(thread, t) : ''
    return row ? [row.title, state, row.workspace, row.time].filter(Boolean).join(', ') : ''
  }

  /** A sign in words, where no hover card says it. */
  const tipAt = ({ clientX, clientY, currentTarget }: React.PointerEvent): string => {
    const box = currentTarget.getBoundingClientRect()
    const [x, y] = [clientX - box.left, clientY - box.top]
    const inside = ({ rect: [left, top, width, height] }: BloodControl): boolean =>
      x >= left && x < left + width && y >= top && y < top + height
    if (controls.some((control) => isBell(control) && inside(control))) {
      return [feed.words.bell, bell.summary].filter(Boolean).join(' · ')
    }
    const row = controls.findLast((control) => control.row && inside(control))?.row
    if (row?.kind === 'session') {
      return x < SIGN_END && feed.sessions.items[row.at]?.mark ? sessions.stateOf(row.at) : ''
    }
    return row?.kind === 'project' ? headingState(row.at) : ''
  }

  return (
    <div
      ref={setHost}
      className={cn('relative isolate min-h-0 flex-1', covered && 'hidden')}
      data-blood-sidebar=""
    >
      {covered ? null : (
        <ListShortcuts
          scroller={mirror}
          threads={steppable}
          selectedKey={frontKey}
          open={actions.open}
        />
      )}
      <canvas
        ref={canvasRef}
        aria-hidden
        className={cn('absolute inset-0 size-full', dragging && 'pointer-events-none')}
        onPointerMove={(event) => {
          handle.current?.send(BLOOD_EVENT.move, event.clientX, event.clientY)
          const row = handle.current?.bare(event.clientX, event.clientY)
          cards.current?.over(row ?? null, event)
          const tip = tipAt(event)
          if (event.currentTarget.title !== tip) {
            event.currentTarget.title = tip
          }
        }}
        onPointerLeave={(event) => {
          handle.current?.leave()
          cards.current?.over(null, event)
        }}
        onPointerDown={(event) => {
          cards.current?.dismiss()
          pointer.current = { x: event.clientX, y: event.clientY }
          if (event.button === 0) {
            event.currentTarget.setPointerCapture(event.pointerId)
            const row = handle.current?.bare(event.clientX, event.clientY)
            handle.current?.send(BLOOD_EVENT.down, event.clientX, event.clientY)
            if (row) {
              bots.current?.grab(row, event)
            }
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
            data-activity-bell={isBell(control) ? '' : undefined}
            aria-label={nameOf(control)}
            aria-describedby={isBell(control) ? bellId : undefined}
            aria-current={control.selected || undefined}
            aria-expanded={foldOf(control)}
            aria-disabled={
              (control.row?.kind === 'line' && lineAt(control.row.at)?.is === 'text') || undefined
            }
            data-thread-target={control.row?.kind === 'thread' ? '' : undefined}
            className="absolute rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
            style={{
              left: control.rect[0],
              top: control.rect[1],
              width: control.rect[2],
              height: control.rect[3]
            }}
            onFocus={({ currentTarget }) => {
              if (currentTarget.matches(':focus-visible')) {
                const { x, y } = currentTarget.getBoundingClientRect()
                cards.current?.over(control, { clientX: x, clientY: y, buttons: 0 })
              }
            }}
            onBlur={({ relatedTarget }) => {
              if (!isInAnswerCard(relatedTarget)) {
                cards.current?.over(null, { clientX: 0, clientY: 0, buttons: 0 })
              }
            }}
            aria-keyshortcuts={
              control.row?.kind === 'bot' || control.row?.kind === 'line' ? 'ArrowRight' : undefined
            }
            onKeyDown={(event) => {
              const { altKey, ctrlKey, key, metaKey, shiftKey } = event
              const plain = !(altKey || ctrlKey || metaKey || shiftKey)
              if (plain && key === 'ArrowRight' && cards.current?.enter()) {
                event.preventDefault()
                return
              }
              bots.current?.pinKey(control.row, event)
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
              <span id={bellId} className="sr-only">
                {bell.summary}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      <BloodCards
        ref={cards}
        {...subjects}
        ids={shown.feed.threads}
        controls={controls}
        botOf={(control) => bots.current?.nameOf(control) ?? null}
        botTrigger={(control) => bots.current?.cardTrigger(control) ?? null}
        onLeft={() => bots.current?.left()}
      />
      {covered ? null : <BloodBellMark onBell={onBell} />}
      <BloodBots
        ref={bots}
        look={look}
        controls={controls}
        mirror={mirror}
        names={feed.words}
        scrollRows={scrollRows}
        onRows={setBotRows}
        onDrag={onDrag}
        isHeld={() => cards.current?.holds() ?? false}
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
