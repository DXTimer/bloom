import React from 'react'
import { cn } from '@/lib/class-names'
import type { ComputerVitalReading } from './computer-vital-readings'

export function ComputerVitalBar({
  reading,
  className
}: {
  reading: ComputerVitalReading
  className?: string
}): React.JSX.Element {
  return (
    <span
      aria-hidden
      className={cn('block overflow-hidden rounded-full bg-foreground/10', className)}
    >
      <span
        className={cn(
          'block h-full rounded-full',
          reading.high ? 'bg-status-warning' : 'bg-muted-foreground/60'
        )}
        style={{ width: `${reading.percent ?? 0}%` }}
      />
    </span>
  )
}
