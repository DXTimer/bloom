import type { GlobalSettings } from './global-settings-types'

type BloodSettings = Pick<
  GlobalSettings,
  'experimentalUnifiedSidebar' | 'experimentalBloodSidebar'
> | null

export const drawsSidebarInBlood = (settings: BloodSettings): boolean =>
  settings?.experimentalUnifiedSidebar === true && settings.experimentalBloodSidebar === true

/** The look for the whole window, whose styles are in assets/looks; null leaves Orca's own. */
export const windowLook = (settings: BloodSettings): 'studio' | null =>
  drawsSidebarInBlood(settings) ? 'studio' : null
