import type { GlobalSettings } from './global-settings-types'

const BLOOD_SIDEBAR_LAYOUTS = ['attached', 'floating', 'studio'] as const
export type BloodSidebarLayout = (typeof BLOOD_SIDEBAR_LAYOUTS)[number]

type BloodSettings = Pick<
  GlobalSettings,
  'experimentalUnifiedSidebar' | 'experimentalBloodSidebar' | 'bloodSidebarLayout'
> | null

export const drawsSidebarInBlood = (settings: BloodSettings): boolean =>
  settings?.experimentalUnifiedSidebar === true && settings.experimentalBloodSidebar === true

/** Saved 'frosted-islands' opens in Studio; anything else unknown, such as the earlier 'detached', reads as floating. */
export const bloodSidebarLayout = (settings: BloodSettings): BloodSidebarLayout => {
  const saved: string | undefined = settings?.bloodSidebarLayout
  if (saved === 'frosted-islands') {
    return 'studio'
  }
  return BLOOD_SIDEBAR_LAYOUTS.find((layout) => layout === saved) ?? 'floating'
}

export const floatsBloodSidebar = (settings: BloodSettings): boolean =>
  drawsSidebarInBlood(settings) && bloodSidebarLayout(settings) !== 'attached'

/** The look for the whole window, whose styles are in assets/looks; null leaves Orca's own. */
export function windowLook(settings: BloodSettings): 'studio' | null {
  return drawsSidebarInBlood(settings) && bloodSidebarLayout(settings) === 'studio'
    ? 'studio'
    : null
}
