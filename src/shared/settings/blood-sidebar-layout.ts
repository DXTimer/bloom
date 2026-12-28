import type { GlobalSettings } from './global-settings-types'

const BLOOD_SIDEBAR_LAYOUTS = ['attached', 'floating', 'frosted-islands', 'studio'] as const
export type BloodSidebarLayout = (typeof BLOOD_SIDEBAR_LAYOUTS)[number]

type BloodSettings = Pick<
  GlobalSettings,
  'experimentalUnifiedSidebar' | 'experimentalBloodSidebar' | 'bloodSidebarLayout'
> | null

export const drawsSidebarInBlood = (settings: BloodSettings): boolean =>
  settings?.experimentalUnifiedSidebar === true && settings.experimentalBloodSidebar === true

/** Anything else saved, such as the earlier 'detached', reads as floating. */
export const bloodSidebarLayout = (settings: BloodSettings): BloodSidebarLayout =>
  BLOOD_SIDEBAR_LAYOUTS.find((layout) => layout === settings?.bloodSidebarLayout) ?? 'floating'

export const floatsBloodSidebar = (settings: BloodSettings): boolean =>
  drawsSidebarInBlood(settings) && bloodSidebarLayout(settings) !== 'attached'

/** The look for the whole window, whose styles are in assets/looks; null leaves Orca's own. */
export function windowLook(settings: BloodSettings): 'frosted-islands' | 'studio' | null {
  const layout = bloodSidebarLayout(settings)
  return drawsSidebarInBlood(settings) && (layout === 'frosted-islands' || layout === 'studio')
    ? layout
    : null
}
