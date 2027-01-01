import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, ListVideo, Maximize2, SquarePlay } from 'lucide-react'
import { PLAYER_PANEL_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import type { PlayerNotice } from '#shared/player/player-types'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { acquireWebviewsDragPassthrough } from '@/lib/browser/guest/webview-drag-passthrough'
import { cn } from '@/lib/class-names'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { PlayerChoose } from './PlayerChoose'
import {
  NextButton,
  PlayerButton,
  PlayerProgress,
  PlayPauseButton,
  usePlayerTitle
} from './PlayerControls'
import { defaultPageHeight, PLAYER_MIN_PAGE, usePlayerRoom } from './player-room'
import {
  closePlayerPage,
  keepPlayerHeight,
  offerPlayerPlace,
  playInPlayer,
  readPlayerHeight,
  setPlayerLarge,
  usePlayer
} from './player-store'

// Header 36, controls 38, both borders 2.
const AROUND_PAGE = 76
const WITHOUT_PAGE = 76
const CHOOSING = 150
const KEY_STEP = 16

function clock(seconds: number): string {
  const whole = Math.floor(seconds)
  const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60]
  const two = (value: number): string => String(value).padStart(2, '0')
  return hours ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`
}

function noticeWords(notice: PlayerNotice, t: Translate): string {
  switch (notice) {
    case 'sign-in-refused':
      return t(
        'player.notice.signIn',
        'Google does not let you sign in inside Bloom. You can go on watching without an account.'
      )
    case 'not-loaded':
      return t('player.notice.notLoaded', 'YouTube did not open. Check your connection.')
    case 'stopped':
      return t('player.notice.stopped', 'The page of YouTube stopped.')
  }
}

function Notice({ notice }: { notice: PlayerNotice }): React.JSX.Element {
  const t = useTranslate()
  const { video } = usePlayer()
  const refused = notice === 'sign-in-refused'
  return (
    <div
      role="status"
      className="flex shrink-0 items-start gap-2 border-t border-border px-3 py-2 text-xs"
    >
      <p className="min-w-0 flex-1">{noticeWords(notice, t)}</p>
      {video ? (
        <Button
          variant="outline"
          size="xs"
          onClick={() => {
            void playInPlayer(video.url, video.at)
          }}
        >
          {refused
            ? t('player.notice.back', 'Back to the video')
            : t('player.notice.again', 'Try again')}
        </Button>
      ) : null}
    </div>
  )
}

/** Its top edge makes the page higher or lower, by mouse and keyboard. */
function HeightHandle({
  height,
  most,
  onChange
}: {
  height: number
  most: number
  onChange: (height: number, done: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const drag = useRef<{ y: number; from: number; last: number; release: () => void } | null>(null)
  const clamp = (value: number): number => Math.min(most, Math.max(PLAYER_MIN_PAGE, value))
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="horizontal"
      aria-label={t('player.height', 'Height of the player')}
      aria-valuenow={Math.round(height)}
      aria-valuemin={PLAYER_MIN_PAGE}
      aria-valuemax={Math.round(most)}
      data-player-height=""
      onPointerDown={(event) => {
        if (event.button === 0) {
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          const release = acquireWebviewsDragPassthrough()
          drag.current = { y: event.clientY, from: height, last: height, release }
        }
      }}
      onPointerMove={(event) => {
        const current = drag.current
        if (current) {
          current.last = clamp(current.from + current.y - event.clientY)
          onChange(current.last, false)
        }
      }}
      onLostPointerCapture={() => {
        const ended = drag.current
        drag.current = null
        ended?.release()
        if (ended && ended.last !== ended.from) {
          onChange(ended.last, true)
        }
      }}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowUp' ? KEY_STEP : event.key === 'ArrowDown' ? -KEY_STEP : 0
        if (step) {
          event.preventDefault()
          onChange(clamp(height + step), true)
        }
      }}
    />
  )
}

function ChooseButton(): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const label = t('player.chooseOther', 'Choose something else')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost-muted" size="icon-xs" aria-label={label} title={label}>
          <ListVideo className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <div className="flex flex-col items-start gap-2 p-3 *:[form]:w-full">
          <PlayerChoose onDone={() => setOpen(false)} />
          <Button
            variant="ghost-muted"
            size="xs"
            className="-ml-2 h-7"
            onClick={() => {
              setOpen(false)
              closePlayerPage(true)
            }}
          >
            {t('player.close', 'Close this video')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** The empty place in the panel over which PlayerPageHost draws the page. */
function PagePlace({ height }: { height: number }): React.JSX.Element {
  useLayoutEffect(() => offerPlayerPlace('panel'), [])
  return <div data-player-place="panel" style={{ height }} className="shrink-0 bg-muted" />
}

export default function PlayerPanel({ side }: { side: 'left' | 'right' }): React.JSX.Element {
  const t = useTranslate()
  const root = useRef<HTMLElement>(null)
  const contentId = useId()
  const { video, open, page, large } = usePlayer()
  const title = usePlayerTitle()
  const room = usePlayerRoom(root, side)
  const [kept, setKept] = useState(readPlayerHeight)
  const wantsFold = useAppStoreKey('collapsedGroups', (groups) =>
    groups.has(PLAYER_PANEL_GROUP_KEY)
  )
  const showsPage = open && !large
  const chosen = video !== null || open
  const most = Math.max(PLAYER_MIN_PAGE, (room?.height ?? Infinity) - AROUND_PAGE)
  const height = Math.min(
    most,
    Math.max(PLAYER_MIN_PAGE, kept ?? defaultPageHeight(room?.width ?? 0))
  )
  // The lists beside it go first in a low window; the person's own fold stays what it was.
  const squeezed =
    room !== null &&
    room.height < (showsPage ? PLAYER_MIN_PAGE + AROUND_PAGE : chosen ? WITHOUT_PAGE : CHOOSING)
  const folded = wantsFold || squeezed
  const largeLabel = large
    ? t('player.makeSmall', 'Back to the panel')
    : t('player.makeLarge', 'Show large')
  return (
    <section
      ref={root}
      data-look-panel=""
      data-player-panel={side}
      aria-label={t('player.title', 'Player')}
      className="relative flex w-0 min-w-full shrink-0 flex-col"
    >
      {folded || !showsPage ? null : (
        <HeightHandle
          height={height}
          most={most}
          onChange={(next, done) => {
            setKept(next)
            if (done) {
              keepPlayerHeight(next)
            }
          }}
        />
      )}
      <h2 className="relative h-(--app-header-height) shrink-0 text-[13px] font-semibold">
        <button
          type="button"
          data-player-fold=""
          aria-expanded={!folded}
          aria-controls={contentId}
          aria-disabled={squeezed}
          aria-label={
            chosen ? `${t('player.title', 'Player')}, ${title}` : t('player.title', 'Player')
          }
          title={
            squeezed
              ? t('player.tooLow', 'The window is too low to show the player here')
              : undefined
          }
          className={cn(
            'absolute inset-0 flex items-center rounded-t-[inherit] border-b px-3 outline-none transition-[border-color] duration-[260ms] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none',
            folded ? 'border-transparent' : 'border-border'
          )}
          onClick={() => {
            if (!squeezed) {
              appStoreActions.toggleCollapsedGroup(PLAYER_PANEL_GROUP_KEY)
            }
          }}
        >
          <ChevronDown
            aria-hidden
            className={cn(
              'mr-0.5 ml-auto size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
              folded && '-rotate-90'
            )}
          />
        </button>
        <div className="pointer-events-none relative flex size-full items-center gap-2 pr-8 pl-3 *:[button]:pointer-events-auto">
          {folded && chosen ? (
            <>
              <PlayPauseButton className="-mx-1" />
              <span className="min-w-0 flex-1 truncate text-xs font-normal">{title}</span>
              <NextButton />
            </>
          ) : (
            <>
              <SquarePlay className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{t('player.title', 'Player')}</span>
            </>
          )}
          <span className="flex shrink-0 items-center gap-1 *:[button]:pointer-events-auto">
            {open && (!folded || squeezed || large) ? (
              <PlayerButton label={largeLabel} onClick={() => setPlayerLarge(!large)}>
                <Maximize2 className="size-3.5" />
              </PlayerButton>
            ) : null}
            {chosen && !folded ? <ChooseButton /> : null}
          </span>
        </div>
        {folded && chosen ? (
          <div className="absolute inset-x-3 bottom-0">
            <PlayerProgress />
          </div>
        ) : null}
      </h2>
      <div
        id={contentId}
        inert={folded}
        className={cn(
          'grid transition-[grid-template-rows] duration-[260ms] ease-out motion-reduce:transition-none',
          folded ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
        )}
      >
        <div className="flex min-h-0 flex-col overflow-hidden">
          {showsPage && !folded ? <PagePlace height={height} /> : null}
          {open && large ? (
            <p className="px-3 py-3 text-xs text-muted-foreground">
              {t('player.isLarge', 'Shown large over the chat.')}
            </p>
          ) : null}
          {page?.notice ? <Notice notice={page.notice} /> : null}
          {chosen ? (
            <>
              <PlayerProgress />
              <div className="flex h-9 shrink-0 items-center gap-2 pr-2 pl-3">
                <PlayPauseButton className="-mx-1" />
                <span title={title} className="min-w-0 flex-1 truncate text-xs">
                  {title}
                </span>
                {/* Stands ready after a restart: nothing of YouTube is there until Play. */}
                {!open && video && video.at >= 1 ? (
                  <span className="mr-1 shrink-0 text-xs text-muted-foreground tabular-nums">
                    {clock(video.at)}
                  </span>
                ) : null}
                <NextButton />
              </div>
            </>
          ) : (
            <div className="p-3">
              <PlayerChoose />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
