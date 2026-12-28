import { Suspense, type ReactNode } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'

const StudioAgentsPanel = lazyWithRetry(() => import('./StudioAgentsPanel'))
const StudioTerminalPanel = lazyWithRetry(() => import('./StudioTerminalPanel'))

/** Stacks Orca's right sidebar between two panels of its own; off, it adds no box around it. */
export function StudioRightColumn({
  on,
  open,
  children
}: {
  on: boolean
  open: boolean
  children: ReactNode
}): React.JSX.Element {
  return (
    <div
      data-studio-right=""
      className={on ? 'flex min-h-0 shrink-0 flex-col gap-2' : 'contents'}
      hidden={on && !open}
    >
      {on && open ? (
        <Suspense fallback={null}>
          <StudioAgentsPanel />
        </Suspense>
      ) : null}
      {children}
      {on && open ? (
        <Suspense fallback={null}>
          <StudioTerminalPanel />
        </Suspense>
      ) : null}
    </div>
  )
}
