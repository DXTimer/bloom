import { SquarePlay } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { canPlayInPlayer, sendTabToPlayer } from './send-tab-to-player'

/** In the menu of a tab that shows a video of YouTube, while the player is on. */
export function PlayInPlayerItem({
  browserPageId
}: {
  browserPageId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const url = useAppStoreKey(
    'browserPagesByWorkspace',
    (byWorkspace) =>
      Object.values(byWorkspace)
        .flat()
        .find((page) => page.id === browserPageId)?.url
  )
  return canPlayInPlayer(url) ? (
    <DropdownMenuItem onSelect={() => void sendTabToPlayer(browserPageId, url)}>
      <SquarePlay className="size-3.5" />
      {t('player.playHere', 'Play in the Player')}
    </DropdownMenuItem>
  ) : null
}
