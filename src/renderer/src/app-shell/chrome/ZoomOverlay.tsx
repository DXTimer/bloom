import { useCallback, useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { keepFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { getUIZoomFactor } from './ui-zoom'
import {
  addZoomLevelChangedListener,
  type ZoomLevelChangedEventDetail,
  type ZoomTargetType
} from './zoom-events'
import { ZOOM_BUBBLE_ATTRIBUTE } from './resolve-zoom-target'

const DISPLAY_MS = 2000
const FADE_MS = 150
// A browser page loses focus to any press outside it, a few ms after the click.
const PAGE_BLUR_MS = 50
const GAP_DIP = 8
// The panel tabs and the toolbar right under the header, whose buttons the bubble would cover.
const BUTTON_ROWS_PX = 72

function zoomTitle(t: ReturnType<typeof useTranslate>, type: ZoomTargetType): string {
  switch (type) {
    case 'ui':
      return t('auto.components.ZoomOverlay.uiZoom', 'UI Zoom')
    case 'editor':
      return t('auto.components.ZoomOverlay.editorZoom', 'Editor Zoom')
    case 'terminal':
      return t('auto.components.ZoomOverlay.terminalZoom', 'Terminal Zoom')
    case 'chat':
      return t('auto.components.ZoomOverlay.chatZoom', 'Chat Zoom')
    case 'browser':
      return t('auto.components.ZoomOverlay.browserZoom', 'Page Zoom')
  }
}

function topBelowHeaderDip(): number {
  const headerBottom =
    document.querySelector('[data-studio-bar]')?.getBoundingClientRect().bottom ??
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--app-header-height')
    )
  return (headerBottom + BUTTON_ROWS_PX) * getUIZoomFactor() + GAP_DIP
}

/** The percentage after a zoom step, as in a browser: centred under the header, gone after a moment. */
export function ZoomOverlay(): React.JSX.Element {
  const t = useTranslate()
  const [detail, setDetail] = useState<ZoomLevelChangedEventDetail | null>(null)
  const [visible, setVisible] = useState(false)
  const [topDip, setTopDip] = useState(0)
  const timerRef = useRef<number | undefined>(undefined)
  const hoveredRef = useRef(false)
  const focusedRef = useRef(false)
  const pressedFromRef = useRef<Element | null>(null)

  const keepUntilLeft = useCallback(() => {
    window.clearTimeout(timerRef.current)
    setVisible(true)
    if (hoveredRef.current || focusedRef.current) {
      return
    }
    timerRef.current = window.setTimeout(() => {
      setVisible(false)
      timerRef.current = window.setTimeout(() => setDetail(null), FADE_MS)
    }, DISPLAY_MS)
  }, [])

  useEffect(() => {
    const unsubscribe = addZoomLevelChangedListener((next) => {
      setDetail(next)
      // The header grows with the zoom; the button under the pointer must not move away.
      if (!hoveredRef.current) {
        setTopDip(topBelowHeaderDip())
      }
      keepUntilLeft()
    })
    return () => {
      unsubscribe()
      window.clearTimeout(timerRef.current)
    }
  }, [keepUntilLeft])

  const hold = (ref: { current: boolean }, held: boolean) => () => {
    ref.current = held
    keepUntilLeft()
  }
  const title = detail ? zoomTitle(t, detail.type) : ''

  return (
    <>
      <div role="status" className="sr-only">
        {detail ? `${title} ${detail.percent}%` : ''}
      </div>
      {detail ? (
        <div
          {...{ [ZOOM_BUBBLE_ATTRIBUTE]: '' }}
          {...keepFocusPressProps}
          data-paints-over-native-views=""
          role="group"
          aria-label={title}
          onPointerEnter={hold(hoveredRef, true)}
          onPointerLeave={hold(hoveredRef, false)}
          onFocus={hold(focusedRef, true)}
          onBlur={hold(focusedRef, false)}
          // An open dialog would take a press here as a press outside it, and close.
          onPointerDown={(event) => {
            event.stopPropagation()
            pressedFromRef.current = document.activeElement
          }}
          onClick={() => {
            const page = pressedFromRef.current
            if (page instanceof HTMLElement && page.tagName === 'WEBVIEW') {
              window.setTimeout(() => {
                if (document.activeElement === document.body) {
                  page.focus()
                }
              }, PAGE_BLUR_MS)
            }
          }}
          // Undoes the window's zoom, so sizes and offsets here are window DIP.
          style={{ zoom: 1 / getUIZoomFactor(), top: topDip }}
          className={cn(
            'pointer-events-auto fixed inset-x-0 z-[65] mx-auto flex w-fit items-center gap-1 rounded-md border border-floating-border bg-popover py-1 pr-1 pl-3 text-popover-foreground shadow-floating transition-opacity duration-150 motion-reduce:transition-none',
            !visible && 'opacity-0'
          )}
        >
          {detail.type === 'ui' ? null : (
            <span className="mr-1 text-xs text-muted-foreground">{title}</span>
          )}
          <span className="mr-1 min-w-10 text-sm font-medium tabular-nums">{detail.percent}%</span>
          <ZoomStepButton
            label={t('settings.appearance.uiZoom.zoomOut', 'Zoom out')}
            disabled={!detail.canZoomOut}
            onStep={() => detail.zoom('out')}
          >
            <Minus />
          </ZoomStepButton>
          <ZoomStepButton
            label={t('settings.appearance.uiZoom.zoomIn', 'Zoom in')}
            disabled={!detail.canZoomIn}
            onStep={() => detail.zoom('in')}
          >
            <Plus />
          </ZoomStepButton>
          <Button variant="ghost" size="xs" onClick={() => detail.zoom('reset')}>
            {t('auto.components.settings.UIZoomControl.c2c64b24d0', 'Reset')}
          </Button>
        </div>
      ) : null}
    </>
  )
}

/** aria-disabled, not disabled: at the last step a disabled button would drop keyboard focus. */
function ZoomStepButton({
  label,
  disabled,
  onStep,
  children
}: {
  label: string
  disabled: boolean
  onStep: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      aria-disabled={disabled}
      className={cn(disabled && 'cursor-default hover:bg-transparent dark:hover:bg-transparent')}
      onClick={disabled ? undefined : onStep}
    >
      {children}
    </Button>
  )
}
