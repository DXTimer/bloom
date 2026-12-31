import type { GlobalSettings } from './global-settings-types'

/** Off unless switched on: Bloom's one sign for working is the ring (docs/STYLEGUIDE.md). */
export function newAgentLoaderEnabled(
  settings: Pick<GlobalSettings, 'experimentalNewAgentLoader'> | null | undefined
): boolean {
  return settings?.experimentalNewAgentLoader === true
}
