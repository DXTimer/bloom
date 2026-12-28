import type { GlobalSettings } from './global-settings-types'

export type BloodSidebarLayout = 'floating' | 'attached'

type BloodSettings = Pick<
  GlobalSettings,
  'experimentalUnifiedSidebar' | 'experimentalBloodSidebar' | 'bloodSidebarLayout'
> | null

export const drawsSidebarInBlood = (settings: BloodSettings): boolean =>
  settings?.experimentalUnifiedSidebar === true && settings.experimentalBloodSidebar === true

/** Anything else saved, such as the earlier 'detached', reads as floating. */
export const bloodSidebarLayout = (settings: BloodSettings): BloodSidebarLayout =>
  settings?.bloodSidebarLayout === 'attached' ? 'attached' : 'floating'

export const floatsBloodSidebar = (settings: BloodSettings): boolean =>
  drawsSidebarInBlood(settings) && bloodSidebarLayout(settings) === 'floating'
