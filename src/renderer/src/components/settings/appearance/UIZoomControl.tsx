import { useEffect, useState } from 'react'
import { Button } from '../../ui/button'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import { changeUIZoom, uiZoomSteps } from '@/app-shell/chrome/change-ui-zoom'
import { addZoomLevelChangedListener } from '@/app-shell/chrome/zoom-events'
import { useTranslate } from '@/i18n/use-translate'

export function UIZoomControl(): React.JSX.Element {
  const t = useTranslate()
  const [zoomLevel, setZoomLevel] = useState(() => window.api.ui.getZoomLevel())

  useEffect(() => addZoomLevelChangedListener(() => setZoomLevel(window.api.ui.getZoomLevel())), [])

  const { percent, canZoomIn, canZoomOut } = uiZoomSteps(zoomLevel)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => changeUIZoom('out')}
        disabled={!canZoomOut}
        aria-label={t('settings.appearance.uiZoom.zoomOut', 'Zoom out')}
      >
        <Minus className="size-3" />
      </Button>
      <span className="w-14 text-center text-sm tabular-nums text-foreground">{percent}%</span>
      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => changeUIZoom('in')}
        disabled={!canZoomIn}
        aria-label={t('settings.appearance.uiZoom.zoomIn', 'Zoom in')}
      >
        <Plus className="size-3" />
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => changeUIZoom('reset')}
        disabled={zoomLevel === 0}
        className="ml-1 gap-1.5"
      >
        <RotateCcw className="size-3" />
        {t('auto.components.settings.UIZoomControl.c2c64b24d0', 'Reset')}
      </Button>
    </div>
  )
}
