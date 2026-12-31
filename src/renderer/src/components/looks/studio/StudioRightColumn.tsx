import { Suspense, type ReactNode } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useAppStoreKey } from '@/store/use-app-store-keys'

const StudioArtifactsPanel = lazyWithRetry(() => import('./artifacts/StudioArtifactsPanel'))
const StudioUsagePanel = lazyWithRetry(() => import('./usage/StudioUsagePanel'))
const StudioTerminalPanel = lazyWithRetry(() => import('./StudioTerminalPanel'))

/** Stacks Orca's right sidebar on the artifacts, the usage and the terminal panel; off, it adds no box around it. */
export function StudioRightColumn({
  on,
  open,
  children
}: {
  on: boolean
  open: boolean
  children: ReactNode
}): React.JSX.Element {
  const usage = useAppStoreKey('settings', (settings) => settings?.showUsagePanel !== false)
  return (
    <div
      data-studio-right=""
      className={on ? 'flex min-h-0 shrink-0 flex-col gap-2' : 'contents'}
      hidden={on && !open}
    >
      {children}
      {on && open ? (
        <Suspense fallback={null}>
          <StudioArtifactsPanel />
        </Suspense>
      ) : null}
      {on && open && usage ? (
        <Suspense fallback={null}>
          <StudioUsagePanel />
        </Suspense>
      ) : null}
      {on && open ? (
        <Suspense fallback={null}>
          <StudioTerminalPanel />
        </Suspense>
      ) : null}
    </div>
  )
}
