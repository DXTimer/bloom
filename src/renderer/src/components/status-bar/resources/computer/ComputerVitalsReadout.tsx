import React from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { ComputerVitalBar } from './ComputerVitalBar'
import { computerVitalReadings, formatVitalPercent } from './computer-vital-readings'
import { useComputerVitals } from './use-computer-vitals'

/** The status bar's CPU, RAM and disk: with bars, then numbers only, then `narrow` as the bar gets narrower. */
export function ComputerVitalsReadout({
  descriptionId,
  otherMachineShown,
  narrow
}: {
  descriptionId: string
  /** The open session runs elsewhere, so the numbers say whose they are. */
  otherMachineShown: boolean
  narrow: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const readings = computerVitalReadings(useComputerVitals(), t)
  const thisComputer = t('resourceManager.computer.title', 'This computer')
  return (
    <>
      <span hidden id={descriptionId}>
        {`${thisComputer}: ${readings
          .map((reading) => `${reading.label} ${formatVitalPercent(reading.percent)}`)
          .join(', ')}`}
      </span>
      <span className="hidden items-center gap-3 text-[11px] tabular-nums text-foreground @min-[600px]/status-bar:flex">
        {otherMachineShown && <span className="text-muted-foreground">{thisComputer}</span>}
        {readings.map((reading) => (
          <span key={reading.id} className="flex items-center gap-1.5">
            <span className="text-muted-foreground">{reading.label}</span>
            <ComputerVitalBar
              reading={reading}
              className="hidden h-1 w-6.5 @min-[860px]/status-bar:block"
            />
            {/* Why: room for "100%", so a changing value never moves its neighbours. */}
            <span className={cn('w-[4.5ch] text-left', reading.high && 'text-status-warning-text')}>
              {formatVitalPercent(reading.percent)}
            </span>
          </span>
        ))}
      </span>
      <span
        className={cn(
          'inline-flex items-center gap-1.5 text-muted-foreground @min-[600px]/status-bar:hidden',
          readings.some((reading) => reading.high) && 'text-status-warning-text'
        )}
      >
        {narrow}
      </span>
    </>
  )
}
