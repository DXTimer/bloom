import type { ComputerVitals } from '../../../../../../shared/diagnostics/computer-vitals'
import type { Translate } from '@/i18n/use-translate'
import { formatMemoryCompact } from '../popover/resource-memory-format'

/** Used % from which a value counts as high and takes the warning color. */
const HIGH_PERCENT = { cpu: 90, ram: 85, disk: 85 } as const

export type ComputerVitalReading = {
  id: keyof typeof HIGH_PERCENT
  label: string
  /** Null while unread. */
  percent: number | null
  high: boolean
  /** The popover's wording, such as "28.7 GB of 48 GB". */
  detail: string
}

const UNREAD = '–'

export function formatVitalPercent(percent: number | null): string {
  return percent === null ? UNREAD : `${percent}%`
}

function usedPercent(used: number, total: number): number | null {
  return total > 0 ? Math.round(Math.min(1, Math.max(0, used / total)) * 100) : null
}

// Why: Finder counts disks in powers of ten and Windows in powers of two; match what the person sees there.
function formatDiskSize(bytes: number): string {
  const unit = navigator.userAgent.includes('Windows') ? 1024 : 1000
  const gigabytes = bytes / unit ** 3
  return gigabytes < unit
    ? `${gigabytes < 10 ? gigabytes.toFixed(1) : Math.round(gigabytes)} GB`
    : `${(gigabytes / unit).toFixed(1)} TB`
}

export function computerVitalReadings(
  vitals: ComputerVitals | null,
  t: Translate
): ComputerVitalReading[] {
  const cpu = vitals?.cpuPercent == null ? null : Math.round(vitals.cpuPercent)
  const memory = vitals?.memory ?? null
  const disk = vitals?.disk ?? null
  const ram = memory && usedPercent(memory.usedBytes, memory.totalBytes)
  const diskUsed = disk && usedPercent(disk.totalBytes - disk.freeBytes, disk.totalBytes)
  const reading = (
    id: ComputerVitalReading['id'],
    label: string,
    percent: number | null,
    detail: string | null
  ): ComputerVitalReading => ({
    id,
    label,
    percent,
    high: percent !== null && percent >= HIGH_PERCENT[id],
    detail: detail ?? UNREAD
  })
  return [
    reading('cpu', t('resourceManager.computer.cpu', 'CPU'), cpu, formatVitalPercent(cpu)),
    reading(
      'ram',
      t('resourceManager.computer.ram', 'RAM'),
      ram,
      memory &&
        t('resourceManager.computer.ramOfTotal', '{{used}} of {{total}}', {
          used: formatMemoryCompact(memory.usedBytes),
          total: formatMemoryCompact(memory.totalBytes, 'capacity')
        })
    ),
    reading(
      'disk',
      t('resourceManager.computer.disk', 'Disk'),
      diskUsed,
      disk &&
        t('resourceManager.computer.diskFree', '{{free}} free', {
          free: formatDiskSize(disk.freeBytes)
        })
    )
  ]
}
