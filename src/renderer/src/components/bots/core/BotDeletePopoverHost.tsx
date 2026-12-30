import { Suspense, useSyncExternalStore } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { readBotDeleteRequest, subscribeBotDeleteRequest } from './bot-delete-request'

const BotDeletePopover = lazy(() =>
  import('./BotDeletePopover').then((m) => ({ default: m.BotDeletePopover }))
)

/** Stands once at the app's root and shows what `requestBotDelete` asks. */
export function BotDeletePopoverHost(): React.JSX.Element | null {
  const current = useSyncExternalStore(subscribeBotDeleteRequest, readBotDeleteRequest)
  if (!current) {
    return null
  }
  return (
    <Suspense fallback={null}>
      <BotDeletePopover key={current.id} request={current.request} />
    </Suspense>
  )
}
