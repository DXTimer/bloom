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
  if (!settings.experimentalUnifiedSidebar || !settings.experimentalBloodSidebar) {
    return null
  }
  const entry = getBloodSidebarLayoutEntry()
  return (
    <SearchableSetting {...entry} forceVisible={forceVisible}>
      <SettingsRow
        label={entry.title}
        description={entry.description}
        control={
          <SettingsSegmentedControl<'detached' | 'attached'>
            size="sm"
            value={settings.bloodSidebarLayout ?? 'detached'}
            onChange={(bloodSidebarLayout) => void updateSettings({ bloodSidebarLayout })}
            ariaLabel={entry.title}
            options={[
              {
                value: 'detached',
                label: t('settings.bloodSidebarLayout.detached', 'Own window')
              },
              {
                value: 'attached',
                label: t('settings.bloodSidebarLayout.attached', 'In the Orca window')
              }
            ]}
          />
        }
      />
    </SearchableSetting>
  )
}
