import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Columns2, Minus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { liveBrowserPageWidth } from '@/lib/browser/live-view/live-browser-page-width'
import {
  floatBrowserTab,
  useFloatedBrowserTab,
  type LiveBrowserFloat
} from '@/lib/browser/live-view/live-browser-windows'
import { scaleBrowserPage } from '@/lib/browser/guest/browser-page-viewport'
import { acquireWebviewsDragPassthrough } from '@/lib/browser/guest/webview-drag-passthrough'
import { cn } from '@/lib/class-names'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import {
  clampLiveBrowserGeometry,
  defaultLiveBrowserGeometry,
  readLiveBrowserGeometry,
  resizeLiveBrowserGeometry,
  saveLiveBrowserGeometry,
  type LiveBrowserGeometry
} from './live-browser-geometry'
import type { ChatLiveBrowserPage } from './use-chat-live-browser-pages'
import { LiveBrowserDot } from './LiveBrowserDot'
import { takeLiveBrowserFocusRequest } from './live-browser-window-focus'

const KEY_STEP = 16
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP]
}

type Room = { width: number; height: number; dockHeight: number }

function siteOf(url: string): string {
  try {
    const { host, pathname, protocol } = new URL(url)
    return protocol === 'file:' ? pathname : `${host}${pathname === '/' ? '' : pathname}`
  } catch {
    return url
  }
}

function pageLabel(t: Translate, { page, workerName }: ChatLiveBrowserPage): string {
  const name = page.title || siteOf(page.url)
  return workerName === null
    ? name
    : t('components.browserLiveView.pageOfWorker', '{{page}} · {{worker}}', {
        page: name,
        worker: workerName || t('components.browserLiveView.worker', 'a worker')
      })
}

function useRoom(layer: React.RefObject<HTMLElement | null>): Room | null {
  const [room, setRoom] = useState<Room | null>(null)
  useLayoutEffect(() => {
    const element = layer.current
    if (!element) {
      return
    }
    const measure = (): void => {
      const dock = element
        .closest('[data-native-chat-root]')
        ?.querySelector<HTMLElement>('[data-native-chat-dock]')
      const next = {
        width: element.clientWidth,
        height: element.clientHeight,
        // The row of labels stands right above the message box.
        dockHeight: (dock?.offsetHeight ?? 0) + 32
      }
      setRoom((previous) =>
        previous && previous.width === next.width && previous.height === next.height
          ? previous
          : next
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [layer])
  return room
}

/** React also passes on what happens in the page menu, which is drawn outside the window. */
function isInside(event: React.SyntheticEvent): boolean {
  return event.target instanceof Node && event.currentTarget.contains(event.target)
}

type Move = { from: LiveBrowserGeometry; dx: number; dy: number; resize: boolean }

/** Moves or resizes with the pointer. The page lets the pointer through meanwhile, or it would keep it. */
function useGeometryDrag(
  geometry: LiveBrowserGeometry | null,
  move: (move: Move, done: boolean) => void
) {
  const drag = useRef<{
    x: number
    y: number
    from: LiveBrowserGeometry
    last: Move | null
    release: () => void
  } | null>(null)
  useEffect(() => () => drag.current?.release(), [])
  return (resize: boolean) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || !geometry || !isInside(event)) {
        return
      }
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = {
        x: event.clientX,
        y: event.clientY,
        from: geometry,
        last: null,
        release: acquireWebviewsDragPassthrough()
      }
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const current = drag.current
      if (current) {
        const dx = event.clientX - current.x
        const dy = event.clientY - current.y
        current.last = { from: current.from, dx, dy, resize }
        move(current.last, false)
      }
    },
    onLostPointerCapture: () => {
      const ended = drag.current
      drag.current = null
      ended?.release()
      if (ended?.last) {
        move(ended.last, true)
      }
    }
  })
}

/** Floats over its chat with the live page in it. The page itself stays in its tab's own pane, which is
 *  drawn over the empty middle of this window, so it never loads again. */
export function LiveBrowserWindow({
  id,
  shown,
  pages,
  canPutBeside,
  sessionId,
  onChoose,
  onBeside,
  onSmall,
  onClose,
  actions
}: {
  id: string
  shown: ChatLiveBrowserPage
  pages: readonly ChatLiveBrowserPage[]
  canPutBeside: boolean
  sessionId: string
  onChoose: (pageId: string) => void
  onBeside: () => void
  onSmall: (refocus: boolean) => void
  onClose: (refocus: boolean) => void
  actions: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const layer = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const room = useRoom(layer)
  const titleId = useId()
  const [wanted, setWanted] = useState(readLiveBrowserGeometry)
  const [placed, setPlaced] = useState<LiveBrowserGeometry | null>(null)
  if (room && !placed) {
    setPlaced(wanted ?? defaultLiveBrowserGeometry(room))
  }
  // What was chosen is kept, so a chat that grows again gives the window its place back.
  const geometry = room && placed ? clampLiveBrowserGeometry(wanted ?? placed, room) : null
  const move = ({ from, dx, dy, resize }: Move, done: boolean): void => {
    if (!room) {
      return
    }
    const next = clampLiveBrowserGeometry(
      resize
        ? resizeLiveBrowserGeometry(from, dx, dy, room)
        : { ...from, left: from.left + dx, top: from.top + dy },
      room
    )
    setWanted(next)
    if (done) {
      saveLiveBrowserGeometry(next)
    }
  }
  const dragHandlers = useGeometryDrag(geometry, move)
  const moveWithKeys = (event: React.KeyboardEvent, resize: boolean): void => {
    const step = ARROWS[event.key]
    if (!step || !geometry) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const [dx, dy] = step
    move({ from: geometry, dx, dy, resize }, true)
  }

  const { page } = shown
  const anchorName = `--live-browser-${useId().replace(/[^\w-]/g, '')}`
  const float = useMemo<LiveBrowserFloat>(() => ({ owner: id, anchorName }), [anchorName, id])
  const ready = geometry !== null
  useLayoutEffect(() => {
    return ready ? floatBrowserTab(page.workspaceId, page.worktreeId, float) : undefined
  }, [float, page.workspaceId, page.worktreeId, ready])
  const drawnHere = useFloatedBrowserTab(page.workspaceId) === float
  useLayoutEffect(() => {
    return drawnHere ? scaleBrowserPage(page.id, liveBrowserPageWidth(page.id)) : undefined
  }, [drawnHere, page.id])
  useEffect(() => {
    if (ready && takeLiveBrowserFocusRequest(sessionId)) {
      frame.current?.focus({ preventScroll: true })
    }
  }, [ready, sessionId])

  const name = t('components.browserLiveView.title', 'Browser')
  const hasFocus = (): boolean => frame.current?.contains(document.activeElement) === true
  return (
    <div ref={layer} className="pointer-events-none absolute inset-0 z-40">
      {geometry ? (
        <div
          ref={frame}
          id={id}
          role="dialog"
          aria-modal={false}
          aria-labelledby={titleId}
          tabIndex={-1}
          data-live-browser-window={page.id}
          className="pointer-events-auto absolute flex flex-col rounded-xl border border-border bg-popover text-popover-foreground shadow-floating outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={geometry}
          onKeyDown={(event) => {
            if (
              event.key === 'Escape' &&
              isInside(event) &&
              !isImeOwnedKeyboardEvent(event.nativeEvent)
            ) {
              event.preventDefault()
              event.stopPropagation()
              onSmall(true)
            }
          }}
        >
          <div
            className="flex h-9 shrink-0 cursor-grab touch-none items-center gap-1 pr-1.5 pl-1.5 select-none active:cursor-grabbing"
            {...dragHandlers(false)}
          >
            <button
              type="button"
              id={titleId}
              aria-label={t(
                'components.browserLiveView.move',
                '{{name}}, move with the arrow keys',
                {
                  name
                }
              )}
              className="flex h-6 shrink-0 cursor-[inherit] items-center gap-2 rounded-md px-1.5 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onKeyDown={(event) => moveWithKeys(event, false)}
            >
              <LiveBrowserDot live={shown.live} />
              {name}
            </button>
            {pages.length > 1 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="min-w-0 shrink text-muted-foreground"
                    aria-label={t(
                      'components.browserLiveView.choose',
                      'Choose a page, now {{page}}',
                      {
                        page: pageLabel(t, shown)
                      }
                    )}
                    onPointerDown={(event) => event.stopPropagation()}
                  >
                    <span className="truncate">{pageLabel(t, shown)}</span>
                    <ChevronDown aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-w-80">
                  <DropdownMenuRadioGroup value={page.id} onValueChange={onChoose}>
                    {pages.map((each) => (
                      <DropdownMenuRadioItem key={each.pageId} value={each.pageId}>
                        <span className="truncate">{pageLabel(t, each)}</span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <span className="min-w-0 truncate text-xs text-muted-foreground">
                {siteOf(page.url)}
              </span>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <WindowButton
                label={
                  canPutBeside
                    ? t('components.browserLiveView.beside', 'Put beside the chat')
                    : t(
                        'components.browserLiveView.besideElsewhere',
                        'This page is in another workspace, so it can only show here'
                      )
                }
                disabled={!canPutBeside}
                onClick={onBeside}
              >
                <Columns2 className="size-3.5" />
              </WindowButton>
              <WindowButton
                label={t('components.browserLiveView.small', 'Make small')}
                onClick={() => onSmall(hasFocus())}
              >
                <Minus className="size-3.5" />
              </WindowButton>
              <WindowButton
                label={t('components.browserLiveView.close', 'Close, the page stays open')}
                onClick={() => onClose(hasFocus())}
              >
                <X className="size-3.5" />
              </WindowButton>
            </div>
          </div>
          <div className="relative mx-2 min-h-0 flex-1 rounded-md border border-border bg-background">
            <div
              className="absolute inset-0"
              // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: React's CSS types lag behind anchor-name.
              style={{ anchorName } as React.CSSProperties}
            />
            {drawnHere ? null : (
              <p className="flex size-full items-center justify-center p-4 text-center text-xs text-muted-foreground">
                {t('components.browserLiveView.elsewhere', 'This page shows in another chat now.')}
              </p>
            )}
          </div>
          {actions}
          <button
            type="button"
            aria-label={t('components.browserLiveView.resize', 'Resize with the arrow keys')}
            className="absolute -right-1 -bottom-1 size-4 cursor-nwse-resize touch-none rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onKeyDown={(event) => moveWithKeys(event, true)}
            {...dragHandlers(true)}
          />
        </div>
      ) : null}
    </div>
  )
}

function WindowButton({
  label,
  disabled = false,
  onClick,
  children
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          // Not `disabled`: the tooltip says why.
          aria-disabled={disabled}
          className={cn(disabled && 'cursor-default hover:bg-transparent')}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={disabled ? undefined : onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
