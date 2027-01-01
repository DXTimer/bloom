import type { PlayerOpen, PlayerPage, PlayerPress } from '#shared/player/player-types'

/** The YouTube player in a sidebar. */
export type PlayerApi = {
  /** False when it is not an address of YouTube. The window adds the page after the first one. */
  open: (args: PlayerOpen) => Promise<boolean>
  press: (what: PlayerPress) => Promise<void>
  /** Turns the sound softly down, or back up. */
  quiet: (quiet: boolean) => Promise<void>
  onPage: (listener: (page: PlayerPage | null) => void) => () => void
  /** A link of the page that belongs in a tab. */
  onLink: (listener: (url: string) => void) => () => void
}
