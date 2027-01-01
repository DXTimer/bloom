export type PlayerNotice = 'sign-in-refused' | 'not-loaded' | 'stopped'

/** What the page in the player says; null while there is no page. */
export type PlayerPage = {
  url: string
  title: string
  playing: boolean
  /** Seconds; null when nothing plays there, or an advertisement does. */
  at: number | null
  duration: number | null
  hasNext: boolean
  notice: PlayerNotice | null
}

export type PlayerOpen = { url: string; at?: number }
export type PlayerPress = 'play' | 'pause' | 'next'
