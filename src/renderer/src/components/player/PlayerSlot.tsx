import { Suspense } from 'react'
import { playerSide } from '#shared/player/player-settings'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useWindowLook } from '@/components/looks/use-window-look'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useAppStoreKey } from '@/store/use-app-store-keys'

const Panel = lazyWithRetry(() => import('./PlayerPanel'))
const PageHost = lazyWithRetry(() => import('./PlayerPageHost'))

/** The player's panel in one column, or its page at the root of the window. Off, not even its code is fetched. */
export function PlayerSlot({
  side
}: {
  side: 'left' | 'right' | 'page'
}): React.JSX.Element | null {
  const chosen = useAppStoreKey('settings', playerSide)
  const studio = useWindowLook() === 'studio'
  if (!studio || chosen === 'off' || isWebClientLocation()) {
    return null
  }
  return (
    <Suspense fallback={null}>
      {side === 'page' ? <PageHost /> : side === chosen ? <Panel side={side} /> : null}
    </Suspense>
  )
}
