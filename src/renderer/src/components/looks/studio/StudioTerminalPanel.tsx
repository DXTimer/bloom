import { useId, useLayoutEffect, useRef } from 'react'
import { ChevronDown, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { revealFloatingWorkspacePanel } from '@/store/workspaces/floating/floating-workspace-panel-reveal'
import { StudioDot } from './StudioDot'
import { useStudioComputers } from './studio-computers'
import { useTerminalFold } from './use-terminal-fold'

/** The place of Orca's floating terminal; studio.css lays that panel over it and slides both. */
export default function StudioTerminalPanel(): React.JSX.Element {
  const t = useTranslate()
  const root = useRef<HTMLElement>(null)
  const contentId = useId()
  const open = useAppStoreKey('floatingWorkspacePanelOpen')
  const { folded, toggle } = useTerminalFold()
  const { computers } = useStudioComputers()
  // The floating terminal always runs on the computer Orca itself runs on.
  const here = computers.find((computer) => computer.id === 'local')
  useLayoutEffect(() => {
    const app = root.current?.closest('.app-layout')
    app?.setAttribute('data-studio-terminal', '')
    return () => {
      if (useAppStore.getState().floatingWorkspacePanelOpen) {
        // Left open, the terminal waits out of sight; StudioTopBar lifts this once it closes.
        app?.setAttribute('data-studio-terminal', 'away')
      } else {
        app?.removeAttribute('data-studio-terminal')
      }
    }
  }, [])
  useLayoutEffect(() => {
    root.current?.closest('.app-layout')?.toggleAttribute('data-studio-terminal-folded', folded)
  }, [folded])
  return (
    <section
      ref={root}
      data-look-panel=""
      data-studio-terminal-panel=""
      className="w-0 min-w-full shrink-0"
    >
      <h2 className="h-(--app-header-height) text-[13px] font-semibold">
        <button
          type="button"
          data-studio-terminal-fold=""
          aria-expanded={!folded}
          aria-controls={contentId}
          className={cn(
            'flex size-full items-center gap-2 rounded-t-[inherit] border-b px-3 text-left outline-none transition-[border-color] duration-[260ms] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none',
            folded ? 'border-transparent' : 'border-border'
          )}
          onClick={toggle}
        >
          <SquareTerminal className="size-4 shrink-0" aria-hidden />
          {t('studio.terminal', 'Terminal')}
          {here ? (
            <>
              <StudioDot tone={here.tone} />
              <span className="truncate font-normal">{here.name}</span>
            </>
          ) : null}
          <ChevronDown
            aria-hidden
            className={cn(
              'mr-0.5 ml-auto size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
              folded && '-rotate-90'
            )}
          />
        </button>
      </h2>
      <div
        id={contentId}
        data-studio-terminal-slot=""
        inert={folded}
        className="flex items-center justify-center"
      >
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
