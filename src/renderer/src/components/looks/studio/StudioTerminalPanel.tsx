import { useLayoutEffect, useRef } from 'react'
import { Minus, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { TOGGLE_FLOATING_TERMINAL_EVENT } from '@/store/workspaces/floating/floating-workspace-open-intent'
import { revealFloatingWorkspacePanel } from '@/store/workspaces/floating/floating-workspace-panel-reveal'
import { StudioDot } from './StudioDot'
import { useStudioComputers } from './studio-computers'

/** The place of Orca's floating terminal; studio.css lays that panel over it. */
export default function StudioTerminalPanel(): React.JSX.Element {
  const t = useTranslate()
  const root = useRef<HTMLElement>(null)
  const open = useAppStoreKey('floatingWorkspacePanelOpen')
  const { computers } = useStudioComputers()
  // The floating terminal always runs on the computer Orca itself runs on.
  const here = computers.find((computer) => computer.id === 'local')
  useLayoutEffect(() => {
    const app = root.current?.closest('.app-layout')
    app?.setAttribute('data-studio-terminal', '')
    // Left open, the terminal waits out of sight; StudioTopBar lifts this once it closes.
    return () => app?.setAttribute('data-studio-terminal', 'away')
  }, [])
  return (
    <section
      ref={root}
      data-look-panel=""
      className="flex h-[28%] w-0 min-w-full shrink-0 flex-col overflow-hidden"
    >
      <h2 className="flex h-(--app-header-height) shrink-0 items-center gap-2 border-b border-border px-3 text-[13px] font-semibold">
        <SquareTerminal className="size-4" aria-hidden />
        {t('studio.terminal', 'Terminal')}
        {here ? (
          <>
            <StudioDot tone={here.tone} />
            <span className="truncate font-normal">{here.name}</span>
          </>
        ) : null}
        {open ? (
          <Button
            variant="ghost"
            size="icon-xs"
            className="ml-auto"
            aria-label={t('studio.hideTerminal', 'Hide the terminal')}
            title={t('studio.hideTerminal', 'Hide the terminal')}
            onClick={() => window.dispatchEvent(new Event(TOGGLE_FLOATING_TERMINAL_EVENT))}
          >
            <Minus />
          </Button>
        ) : null}
      </h2>
      <div data-studio-terminal-slot="" className="flex min-h-0 flex-1 items-center justify-center">
        {open ? null : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => revealFloatingWorkspacePanel(useAppStore.getState())}
          >
            {t('studio.openTerminal', 'Open the terminal')}
          </Button>
        )}
      </div>
    </section>
  )
}
