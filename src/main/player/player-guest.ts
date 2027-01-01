import { clipboard, Menu, session, type Session, type WebContents } from 'electron'
import { isPlayerPage, isSignInRefused, playerLink } from '#shared/player/player-links'
import type { PlayerNotice, PlayerOpen, PlayerPage, PlayerPress } from '#shared/player/player-types'
import { ORCA_BROWSER_GUEST_WEB_PREFERENCES } from '#shared/browser/guest-lifecycle/browser-guest-web-preferences'
import { setupGuestShortcutForwarding } from '../browser/guest-lifecycle/input/shortcuts/browser-guest-shortcut-forwarding'
import { loadBrowserHub, type BrowserHub } from '../browser/hub/browser-hub-loader'
import { getBrowserProcessUserAgentIdentity } from '../browser/identity/browser-process-user-agent'
import { translateMain } from '../i18n/main-i18n'
import { isFullTrustUIRenderer } from '../ipc/ui'
import { mainWindow } from '../window/app-window-registry'
import { PLAYER_PARTITION, setPlayerGuestPolicy } from './player-guest-policy'
import { pressInPlayer, readPlayerVideo } from './player-page-scripts'
import { PlayerQuiet } from './player-quiet'

const READ_EVERY_MS = 2000
/** A link opens a tab only right after a click or a key in the page. */
const INPUT_COUNTS_MS = 5000
const GRANTED = new Set(['fullscreen', 'clipboard-sanitized-write', 'storage-access'])

type Live = {
  guest: WebContents
  host: WebContents
  quiet: PlayerQuiet
  notice: PlayerNotice | null
  timer: NodeJS.Timeout | null
  inputAt: number
}

let playerSession: Session | null = null
let hub: BrowserHub | null = null
let wanted: PlayerOpen | null = null
let live: Live | null = null

function preparedSession(): Session {
  if (playerSession) {
    return playerSession
  }
  const sess = session.fromPartition(PLAYER_PARTITION)
  // What this browser really is, everywhere: Google decides on that whether it lets a person sign in.
  sess.setUserAgent(getBrowserProcessUserAgentIdentity().electronUserAgent)
  sess.setPermissionRequestHandler((_contents, permission, done) => done(GRANTED.has(permission)))
  sess.setPermissionCheckHandler((_contents, permission) => GRANTED.has(permission))
  sess.setDisplayMediaRequestHandler((_request, done) => done({}))
  sess.on('will-download', (event) => event.preventDefault())
  playerSession = sess
  return sess
}

function send(channel: 'player:page' | 'player:link', value: unknown): void {
  if (live && !live.host.isDestroyed()) {
    live.host.send(channel, value)
  }
}

async function tell(): Promise<void> {
  const from = live
  if (!from || from.guest.isDestroyed()) {
    return
  }
  const video = await readPlayerVideo(from.guest)
  if (live !== from || from.guest.isDestroyed()) {
    return
  }
  const counted = video && !video.advertisement
  const page: PlayerPage = {
    url: from.guest.getURL(),
    title: from.guest.getTitle(),
    playing: video?.playing ?? false,
    at: counted ? video.at : null,
    duration: counted ? video.duration : null,
    hasNext: video?.hasNext ?? false,
    notice: from.notice
  }
  send('player:page', page)
  if (page.playing) {
    from.timer ??= setInterval(() => void tell(), READ_EVERY_MS)
  } else if (from.timer) {
    clearInterval(from.timer)
    from.timer = null
  }
}

function load(guest: WebContents, { url, at }: PlayerOpen): void {
  const address = new URL(url)
  if (at && address.searchParams.has('v')) {
    address.searchParams.set('t', `${Math.floor(at)}s`)
  }
  // did-fail-load says what went wrong.
  guest.loadURL(address.href).catch(() => {})
}

function openInTab(from: Live, url: string): void {
  if (/^https?:/i.test(url) && Date.now() - from.inputAt < INPUT_COUNTS_MS) {
    // One click opens one tab.
    from.inputAt = 0
    send('player:link', url)
  }
}

function showMenu(from: Live, params: Electron.ContextMenuParams): void {
  const { guest } = from
  const { editFlags } = params
  const edit = (label: string, enabled: boolean, run: () => void) => ({
    label,
    enabled,
    click: run
  })
  const items: Electron.MenuItemConstructorOptions[] = params.isEditable
    ? [
        edit(translateMain('player.menu.cut', 'Cut'), editFlags.canCut, () => guest.cut()),
        edit(translateMain('player.menu.copy', 'Copy'), editFlags.canCopy, () => guest.copy()),
        edit(translateMain('player.menu.paste', 'Paste'), editFlags.canPaste, () => guest.paste())
      ]
    : [
        ...(/^https?:/i.test(params.linkURL)
          ? [
              edit(translateMain('player.menu.openInTab', 'Open Link in a Tab'), true, () =>
                send('player:link', params.linkURL)
              ),
              edit(translateMain('player.menu.copyLink', 'Copy Link'), true, () =>
                clipboard.writeText(params.linkURL)
              ),
              { type: 'separator' as const }
            ]
          : []),
        edit(translateMain('player.menu.back', 'Back'), guest.navigationHistory.canGoBack(), () =>
          guest.navigationHistory.goBack()
        ),
        edit(translateMain('player.menu.reload', 'Reload'), true, () => guest.reload())
      ]
  const window = mainWindow()
  if (window) {
    Menu.buildFromTemplate(items).popup({ window })
  }
}

function attach(guest: WebContents, host: WebContents): boolean {
  if (!playerSession || guest.session !== playerSession) {
    return false
  }
  const self: Live = {
    guest,
    host,
    quiet: new PlayerQuiet(guest),
    notice: null,
    timer: null,
    inputAt: 0
  }
  live = self
  guest.setWindowOpenHandler(({ url }) => {
    openInTab(self, url)
    return { action: 'deny' }
  })
  const keepInside = (
    event: Electron.Event<{ url: string; isMainFrame: boolean }> & { url: string }
  ): void => {
    if (event.isMainFrame && !isPlayerPage(event.url)) {
      event.preventDefault()
      openInTab(self, event.url)
    }
  }
  guest.on('will-frame-navigate', keepInside)
  guest.on('will-redirect', keepInside)
  guest.on('will-attach-webview', (event) => event.preventDefault())
  guest.on('input-event', (_event, input) => {
    if (input.type === 'mouseDown' || input.type === 'keyDown' || input.type === 'rawKeyDown') {
      self.inputAt = Date.now()
    }
  })
  guest.on('context-menu', (_event, params) => showMenu(self, params))
  guest.on('did-navigate', (_event, url) => {
    self.notice = isSignInRefused(url) ? 'sign-in-refused' : null
    void tell()
  })
  guest.on('did-fail-load', (_event, code, _text, _url, isMainFrame) => {
    // -3: another page was asked for meanwhile.
    if (isMainFrame && code !== -3) {
      self.notice = 'not-loaded'
      void tell()
    }
  })
  guest.on('render-process-gone', () => {
    self.notice = 'stopped'
    void tell()
  })
  for (const event of ['did-navigate-in-page', 'page-title-updated', 'did-finish-load'] as const) {
    guest.on(event as 'did-finish-load', () => void tell())
  }
  guest.on('media-started-playing', () => void tell())
  guest.on('media-paused', () => void tell())
  const stopShortcuts = setupGuestShortcutForwarding({
    browserTabId: `player:${guest.id}`,
    guest,
    resolveRenderer: () => (host.isDestroyed() ? null : host),
    isLocalRenderer: isFullTrustUIRenderer,
    getKeybindings: () => hub?.browserManager.getKeybindingOverrides(),
    getFloatingWorkspaceShortcutsActive: () =>
      hub?.browserManager.getFloatingWorkspaceShortcutsActive() ?? false,
    browserPage: false
  })
  guest.once('destroyed', () => {
    stopShortcuts()
    if (self.timer) {
      clearInterval(self.timer)
    }
    if (live === self) {
      send('player:page', null)
      live = null
    }
  })
  if (wanted) {
    load(guest, wanted)
  }
  return true
}

setPlayerGuestPolicy({
  admit: (host, webPreferences) => {
    // One at a time, only in the main window.
    if (!playerSession || !wanted || host !== mainWindow()?.webContents) {
      return false
    }
    delete webPreferences.preload
    delete (webPreferences as Record<string, unknown>).preloadURL
    delete webPreferences.additionalArguments
    Object.assign(webPreferences, ORCA_BROWSER_GUEST_WEB_PREFERENCES, {
      partition: PLAYER_PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      nodeIntegrationInWorker: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      enableBlinkFeatures: '',
      disableBlinkFeatures: ''
    } satisfies Electron.WebPreferences)
    return true
  },
  attach,
  applyProxy: async () => {
    if (hub && playerSession) {
      await hub.applyProxyToBrowserSession(playerSession)
    }
  }
})

/** Resolves once the window may add the page, or once it was told to go there. */
export async function openInPlayer({ url, at }: PlayerOpen): Promise<boolean> {
  const link = playerLink(url)
  if (!link) {
    return false
  }
  hub ??= await loadBrowserHub()
  await hub.applyProxyToBrowserSession(preparedSession())
  wanted = { url: link, at }
  if (live && !live.guest.isDestroyed()) {
    live.notice = null
    load(live.guest, wanted)
  }
  return true
}

export function pressPlayer(what: PlayerPress): void {
  if (live && !live.guest.isDestroyed()) {
    void pressInPlayer(live.guest, what).then(() => tell())
  }
}

export function quietPlayer(quiet: boolean): void {
  if (live && !live.guest.isDestroyed()) {
    live.quiet.set(quiet)
  }
}
