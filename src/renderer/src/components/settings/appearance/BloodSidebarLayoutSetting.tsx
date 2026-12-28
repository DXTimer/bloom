import {
  bloodSidebarLayout,
  drawsSidebarInBlood,
  type BloodSidebarLayout
} from '#shared/settings/blood-sidebar-layout'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import { useTranslate } from '@/i18n/use-translate'
import { SettingsRow, SettingsSegmentedControl } from '../form-controls/SettingsFormControls'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { getBloodSidebarLayoutEntry } from './appearance-sidebar-search'

/** Absent unless Blood draws the sidebar. */
export function BloodSidebarLayoutSetting({
  settings,
  updateSettings,
  forceVisible
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void | Promise<void>
  forceVisible?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!drawsSidebarInBlood(settings)) {
    return null
  }
  const entry = getBloodSidebarLayoutEntry()
  return (
    <SearchableSetting {...entry} forceVisible={forceVisible}>
      <SettingsRow
        label={entry.title}
        description={entry.description}
        control={
          <SettingsSegmentedControl<BloodSidebarLayout>
            size="sm"
            value={bloodSidebarLayout(settings)}
            onChange={(layout) => void updateSettings({ bloodSidebarLayout: layout })}
            ariaLabel={entry.title}
            options={[
              {
                value: 'attached',
                label: t('settings.bloodSidebarLayout.attached', 'Attached')
              },
              {
                value: 'floating',
                label: t('settings.bloodSidebarLayout.floating', 'Floating')
              },
              {
                value: 'frosted-islands',
                label: t('settings.bloodSidebarLayout.frostedIslands', 'Frosted Islands')
              },
              {
                value: 'studio',
                label: t('settings.bloodSidebarLayout.studio', 'Studio')
              }
            ]}
          />
        }
      />
    </SearchableSetting>
  )
}
