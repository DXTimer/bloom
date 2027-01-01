import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Minimize2, SquarePlay } from 'lucide-react'
import { playerQuietForBots } from '#shared/player/player-settings'
import { useWebviewDragPassthroughActive } from '@/components/browser-pane/host-guest/drag/use-webview-drag-passthrough-active'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { ORCA_BROWSER_GUEST_WEB_PREFERENCES_ATTRIBUTE } from '#shared/browser/guest-lifecycle/browser-guest-web-preferences'
import { openInTab } from './PlayerChoose'
import { PlayerButton, usePlayerTitle } from './PlayerControls'
import {
  closePlayerPage,
  offerPlayerPlace,
  setPlayerLarge,
  setPlayerPage,
  usePlayer
} from './player-store'
import { PLAYER_PAGE_WIDTH } from './player-room'
import { PlayerQuiet } from './PlayerQuiet'

const LEAST_ZOOM = 0.3
/** A link of the page becomes a tab; without this nothing hears of it. React's types want a yes or no it would drop. */
const HEARS_POPUPS: object = { allowpopups: 'true' }

/** Smaller letters in a narrow panel, so the page shows whole; Google's sign-in fits as it is. */
function fitPage(webview: Electron.WebviewTag): void {
  try {
    const youTube = /(?:^|\.)youtube\.com$/.test(new URL(webview.getURL()).hostname)
    const zoom = youTube
      ? Math.min(1, Math.max(LEAST_ZOOM, webview.offsetWidth / PLAYER_PAGE_WIDTH))
      : 1
    if (webview.offsetWidth > 0 && Math.abs(webview.getZoomFactor() - zoom) > 0.005) {
      webview.setZoomFactor(zoom)
    }
  } catch {
    // Not there yet; its first page asks again.
  }
}

/** The page stays this one element, drawn over the panel's place or the large window: moved in the DOM it would
 *  load again. Without a place it is not drawn, and plays on. */
function Page(): React.JSX.Element {
  const { place } = usePlayer()
  const ref = useRef<Electron.WebviewTag>(null)
  const passthrough = useWebviewDragPassthroughActive()
  useEffect(() => {
    const webview = ref.current
    if (!webview) {
      return
    }
    const fit = (): void => fitPage(webview)
    const sizes = new ResizeObserver(fit)
    sizes.observe(webview)
    webview.addEventListener('did-navigate', fit)
    webview.addEventListener('dom-ready', fit)
    return () => {
      sizes.disconnect()
      webview.removeEventListener('did-navigate', fit)
      webview.removeEventListener('dom-ready', fit)
    }
  }, [])
  return (
    <webview
      ref={(element: HTMLElement | null) => {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Electron makes this element a WebviewTag.
        ref.current = element as Electron.WebviewTag | null
      }}
      data-player-page={place ?? 'none'}
      partition="persist:bloom-player"
      webpreferences={ORCA_BROWSER_GUEST_WEB_PREFERENCES_ATTRIBUTE}
      src="about:blank"
      {...HEARS_POPUPS}
      style={passthrough ? { pointerEvents: 'none' } : undefined}
    />
  )
}

/** Over the chat, never over the whole app. It leaves the message box free. */
function LargeWindow(): React.JSX.Element {
  const t = useTranslate()
  const title = usePlayerTitle()
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => offerPlayerPlace('large'), [])
  useEffect(() => root.current?.focus({ preventScroll: true }), [])
  return (
    <div
      ref={root}
      role="dialog"
      aria-modal={false}
      aria-label={t('player.title', 'Player')}
      tabIndex={-1}
      data-player-large=""
      className="flex flex-col rounded-xl border border-border bg-popover text-popover-foreground shadow-floating outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !isImeOwnedKeyboardEvent(event.nativeEvent)) {
          event.preventDefault()
          event.stopPropagation()
          setPlayerLarge(false)
        }
      }}
    >
      <div className="flex h-9 shrink-0 items-center gap-2 pr-1.5 pl-3">
        <SquarePlay aria-hidden className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{title}</span>
        <PlayerButton
          label={t('player.makeSmall', 'Back to the panel')}
          onClick={() => setPlayerLarge(false)}
        >
          <Minimize2 className="size-3.5" />
        </PlayerButton>
      </div>
      <div data-player-place="large" className="mx-2 mb-2 min-h-0 flex-1 bg-muted" />
    </div>
  )
}

/** Holds the page for as long as the window lives; the panels only say where it shows. */
export default function PlayerPageHost(): React.JSX.Element | null {
  const { open, large } = usePlayer()
  const quiet = useAppStoreKey('settings', playerQuietForBots)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const stops = [window.api.player.onPage(setPlayerPage), window.api.player.onLink(openInTab)]
    setReady(true)
    return () => {
      stops.forEach((stop) => stop())
      // Switched off: the page goes, and what was chosen stands ready for the next time.
      closePlayerPage(false)
    }
  }, [])
  return open && ready ? (
    <>
      {large ? <LargeWindow /> : null}
      <Page />
      {quiet ? <PlayerQuiet /> : null}
    </>
  ) : null
}
