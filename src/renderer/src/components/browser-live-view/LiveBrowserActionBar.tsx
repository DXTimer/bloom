import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { LiveBrowserPage } from '@/lib/browser/live-view/live-browser-pages'
import { liveBrowserStepWords } from './live-browser-step-words'

const STEP_STAYS_MS = 3000

/** The latest step stays readable for a moment after it is done. */
function useStepShown(live: LiveBrowserPage | null): boolean {
  const [passed, setPassed] = useState<LiveBrowserPage['step']>(null)
  const step = live?.step ?? null
  const running = live?.running === true
  useEffect(() => {
    if (!step || running) {
      return
    }
    const timer = window.setTimeout(() => setPassed(step), STEP_STAYS_MS)
    return () => window.clearTimeout(timer)
  }, [step, running])
  return step !== null && (running || passed !== step)
}

/** What the agent does on the page, with Take over and Stop: under the page, in the window and in a split. */
export function LiveBrowserActionBar({
  pageId,
  live,
  working,
  onStop,
  trailing,
  className
}: {
  pageId: string
  live: LiveBrowserPage | null
  /** The agent has a turn that can be stopped. */
  working: boolean
  onStop: () => void
  trailing?: React.ReactNode
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const stepShown = useStepShown(live)
  const held = live?.held === true
  const active = live?.live === true
  const words = held
    ? t('components.browserLiveView.held', 'You have the page. The agent waits.')
    : active
      ? stepShown && live.step
        ? liveBrowserStepWords(t, live.step)
        : working
          ? t('components.browserLiveView.thinking', 'Deciding what to do next')
          : t('components.browserLiveView.idle', 'The agent is not using this page now')
      : t('components.browserLiveView.idle', 'The agent is not using this page now')
  const setHeld = (next: boolean): void => {
    void window.api.browser.setPersonHold?.({ browserPageId: pageId, held: next }).then((done) => {
      if (!done) {
        toast.error(
          next
            ? t('components.browserLiveView.takeOverFailed', 'This page can’t be taken over now.')
            : t('components.browserLiveView.giveBackFailed', 'The page was already given back.')
        )
      }
    })
  }
  return (
    <div className={cn('flex h-9 shrink-0 items-center gap-2 px-2', className)}>
      <p role="status" className="min-w-0 flex-1 truncate pl-1 text-xs text-muted-foreground">
        {words}
      </p>
      {held ? (
        <Button size="xs" onClick={() => setHeld(false)}>
          {t('components.browserLiveView.giveBack', 'Give back')}
        </Button>
      ) : active || working ? (
        <Button size="xs" variant="outline" onClick={() => setHeld(true)}>
          {t('components.browserLiveView.takeOver', 'Take over')}
        </Button>
      ) : null}
      {working ? (
        <Button size="xs" variant="outline" onClick={onStop}>
          {t('components.browserLiveView.stop', 'Stop')}
        </Button>
      ) : null}
      {trailing}
    </div>
  )
}
