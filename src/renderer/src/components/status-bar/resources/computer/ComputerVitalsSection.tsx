import React from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { ComputerVitalBar } from './ComputerVitalBar'
import { computerVitalReadings } from './computer-vital-readings'
import { useComputerVitals } from './use-computer-vitals'

/** The computer's totals, above the list of what the app and its agents use. */
export function ComputerVitalsSection(): React.JSX.Element {
  const t = useTranslate()
  const readings = computerVitalReadings(useComputerVitals(), t)
  return (
    <section
      aria-label={t('resourceManager.computer.title', 'This computer')}
      className="shrink-0 border-b border-border px-3 py-2.5 text-xs tabular-nums"
    >
      <h3 className="mb-1.5 text-2xs text-muted-foreground">
        {t('resourceManager.computer.title', 'This computer')}
      </h3>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
        {readings.map((reading) => (
          <div key={reading.id} className="contents">
            <dt className="font-medium text-foreground">{reading.label}</dt>
            <ComputerVitalBar reading={reading} className="h-1" />
            <dd
              className={cn(
                'min-w-28 text-right text-foreground',
                reading.high && 'text-status-warning-text'
              )}
            >
              {reading.detail}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
