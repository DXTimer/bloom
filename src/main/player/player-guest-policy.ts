import type { WebContents, WebPreferences } from 'electron'

/** The player's own lasting profile. It is in no list of browser profiles, so no tab or agent gets it. */
export const PLAYER_PARTITION = 'persist:bloom-player'

/** What a window's webview rules ask, so opening a window never loads the player. player-guest.ts fills it in. */
export type PlayerGuestPolicy = {
  admit: (host: WebContents, webPreferences: WebPreferences) => boolean
  /** False when the guest is not the player's. */
  attach: (guest: WebContents, host: WebContents) => boolean
  applyProxy: () => Promise<void>
}

let policy: PlayerGuestPolicy | null = null

export function setPlayerGuestPolicy(next: PlayerGuestPolicy): void {
  policy = next
}

/** Refuses until the person chose something to play. */
export const admitPlayerGuest = (host: WebContents, webPreferences: WebPreferences): boolean =>
  policy?.admit(host, webPreferences) ?? false

export const attachPlayerGuest = (guest: WebContents, host: WebContents): boolean =>
  policy?.attach(guest, host) ?? false

/** After the person changed the proxy in Settings. */
export const applyPlayerProxy = (): Promise<void> => policy?.applyProxy() ?? Promise.resolve()
