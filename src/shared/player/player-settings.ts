import type { GlobalSettings } from '../settings/global-settings-types'

export type PlayerSide = 'off' | 'left' | 'right'

export type PlayerSettings = {
  /** The YouTube player in a sidebar; off until the person turns it on. */
  playerSide?: PlayerSide
  /** Turns the player's sound down while a bot newly waits for the person; on unless false. */
  playerQuietForBots?: boolean
}

export function playerSide(settings: Partial<GlobalSettings> | null | undefined): PlayerSide {
  const side = settings?.playerSide
  return side === 'left' || side === 'right' ? side : 'off'
}

export const playerQuietForBots = (settings: Partial<GlobalSettings> | null | undefined): boolean =>
  settings?.playerQuietForBots !== false
