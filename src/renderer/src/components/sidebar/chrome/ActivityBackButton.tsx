import { useEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

/** Leaves Activity for the sidebar it covers; focus comes from the bell that opened it and goes back there. */
export function ActivityBackButton({ onBack }: { onBack: () => void }): React.JSX.Element {
  const t = useTranslate()
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const focused = document.activeElement
    if (!focused || focused === document.body) {
      // Most likely a click on the bell, which went away: no ring, but Tab goes on from here.
      button.current?.focus({ preventScroll: true, focusVisible: false })
    } else if (!focused.checkVisibility()) {
      button.current?.focus({ preventScroll: true })
    }
  }, [])
  const label = t('dashboard.sidebar.backToSidebar', 'Back to sidebar')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={button}
          type="button"
          variant="ghost"
          size="xs"
          aria-label={label}
          onClick={(event) => {
            onBack()
            if (event.detail === 0) {
              requestAnimationFrame(() =>
                document.querySelector<HTMLElement>('[data-activity-bell]')?.focus()
              )
            }
          }}
        >
          <ArrowLeft />
          {t('dashboard.sidebar.back', 'Back')}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="start" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
