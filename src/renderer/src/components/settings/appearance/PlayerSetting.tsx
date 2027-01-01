import type React from 'react'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import { playerQuietForBots, playerSide, type PlayerSide } from '#shared/player/player-settings'
import { useWindowLook } from '@/components/looks/use-window-look'
import { useTranslate } from '@/i18n/use-translate'
import {
  SettingsRow,
  SettingsSegmentedControl,
  SettingsSwitchRow
} from '../form-controls/SettingsFormControls'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { getPlayerEntry } from './appearance-sidebar-search'

export function PlayerSetting({
  settings,
  updateSettings,
  forceVisible
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  forceVisible: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const entry = getPlayerEntry()
  // Its columns are those of Studio.
  return useWindowLook() === 'studio' ? (
    <SearchableSetting
      id="appearance-player"
      {...entry}
      className="space-y-2"
      forceVisible={forceVisible}
    >
      <SettingsRow
        label={entry.title}
        description={entry.description}
        control={
          <SettingsSegmentedControl<PlayerSide>
            size="sm"
            value={playerSide(settings)}
            onChange={(side) => updateSettings({ playerSide: side })}
            ariaLabel={entry.title}
            options={[
              { value: 'off', label: t('settings.player.off', 'Off') },
              { value: 'left', label: t('settings.player.left', 'Left') },
              { value: 'right', label: t('settings.player.right', 'Right') }
            ]}
          />
        }
      />
      {playerSide(settings) === 'off' ? null : (
        <SettingsSwitchRow
          label={t('settings.player.quiet', 'Turn the sound down when a bot needs you')}
          checked={playerQuietForBots(settings)}
          onChange={() => updateSettings({ playerQuietForBots: !playerQuietForBots(settings) })}
        />
      )}
    </SearchableSetting>
  ) : null
}
