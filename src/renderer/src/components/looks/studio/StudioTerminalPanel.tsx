import { useLayoutEffect, useRef } from 'react'
import { SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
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
    return () => app?.removeAttribute('data-studio-terminal')
  }, [])
  const start = (): void => {
    void appStoreActions.updateSettings({ floatingTerminalEnabled: true })
    appStoreActions.setFloatingWorkspacePanelOpen(true)
  }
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
      </h2>
      <div data-studio-terminal-slot="" className="flex min-h-0 flex-1 items-center justify-center">
        {open ? null : (
          <Button variant="outline" size="sm" onClick={start}>
            {t('studio.openTerminal', 'Open the terminal')}
          </Button>
        )}
      </div>
    </section>
  )
}
