import React, { useEffect, useState } from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { ComputerVitalBar } from './ComputerVitalBar'
import {
  computerVitalReadings,
  formatVitalPercent,
  type ComputerVitalReading
} from './computer-vital-readings'
import { useComputerVitals } from './use-computer-vitals'

const FULL_ROOM_KEPT_MS = 30_000

/** Room for two digits. "100%" takes one more and keeps it a while, so 99 and 100 in turn don't move the bar. */
function VitalValue({ reading }: { reading: ComputerVitalReading }): React.JSX.Element {
  const full = reading.percent === 100
  const [keepsFullRoom, setKeepsFullRoom] = useState(full)
  if (full && !keepsFullRoom) {
    setKeepsFullRoom(true)
  }
  useEffect(() => {
    if (full || !keepsFullRoom) {
      return
    }
    const timer = window.setTimeout(() => setKeepsFullRoom(false), FULL_ROOM_KEPT_MS)
    return () => window.clearTimeout(timer)
  }, [full, keepsFullRoom])
  return (
    <span
      className={cn(
        'grid text-right [&>*]:col-start-1 [&>*]:row-start-1',
        reading.high && 'text-status-warning-text'
      )}
    >
      <span aria-hidden className="invisible">
        {formatVitalPercent(keepsFullRoom ? 100 : 10)}
      </span>
      <span>{formatVitalPercent(reading.percent)}</span>
    </span>
  )
}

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
          <span key={reading.id} className="flex items-center gap-1">
            <span className="text-muted-foreground">{reading.label}</span>
            <ComputerVitalBar
              reading={reading}
              className="hidden h-1 w-6.5 @min-[860px]/status-bar:block"
            />
            <VitalValue reading={reading} />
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
