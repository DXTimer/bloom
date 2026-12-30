import { statfs } from 'node:fs/promises'
import os from 'node:os'
import type { ComputerVitals } from '../../shared/diagnostics/computer-vitals'

const SHARED_SAMPLE_MS = 2_000
const CPU_BASELINE_MAX_AGE_MS = 10_000
const CPU_FIRST_SPAN_MS = 500
const DISK_READ_INTERVAL_MS = 60_000
const KIB = 1024

type CpuTimes = { busy: number; total: number; at: number }
type SystemMemoryInfo = Partial<
  Record<'total' | 'free' | 'available' | 'fileBacked' | 'purgeable', number>
>

let cpuBaseline: CpuTimes | null = null
let sample: { at: number; value: Promise<ComputerVitals> } | null = null
let diskReadAt = Number.NEGATIVE_INFINITY
let diskReading: Promise<void> | null = null
let disk: ComputerVitals['disk'] = null

/** Reads platform counters only; no process is started. Windows that ask together share one sample. */
export function readComputerVitals(dataPath: string): Promise<ComputerVitals> {
  const now = performance.now()
  if (!sample || now - sample.at >= SHARED_SAMPLE_MS) {
    sample = { at: now, value: takeSample(dataPath) }
  }
  return sample.value
}

async function takeSample(dataPath: string): Promise<ComputerVitals> {
  const [cpuPercent] = await Promise.all([readCpuPercent(), refreshDisk(dataPath)])
  return { cpuPercent, memory: readMemory(), disk }
}

function readCpuTimes(): CpuTimes {
  let busy = 0
  let total = 0
  for (const { times } of os.cpus()) {
    const active = times.user + times.nice + times.sys + times.irq
    busy += active
    total += active + times.idle
  }
  return { busy, total, at: performance.now() }
}

async function readCpuPercent(): Promise<number | null> {
  let from = cpuBaseline
  // Why: after a pause the old counters would average over the whole time the window was hidden.
  if (!from || performance.now() - from.at > CPU_BASELINE_MAX_AGE_MS) {
    from = readCpuTimes()
    await new Promise((resolve) => setTimeout(resolve, CPU_FIRST_SPAN_MS))
  }
  const to = readCpuTimes()
  cpuBaseline = to
  const total = to.total - from.total
  return total > 0 ? Math.min(100, Math.max(0, ((to.busy - from.busy) / total) * 100)) : null
}

/** macOS counts as Activity Monitor's "Memory Used": file cache and purgeable pages are not in use. */
export function availableMemoryKB(
  platform: NodeJS.Platform,
  info: SystemMemoryInfo
): number | undefined {
  if (platform === 'darwin') {
    return info.free === undefined || info.fileBacked === undefined
      ? undefined
      : info.free + info.fileBacked + (info.purgeable ?? 0)
  }
  return platform === 'linux' ? (info.available ?? info.free) : info.free
}

function readMemory(): ComputerVitals['memory'] {
  try {
    const info: SystemMemoryInfo = process.getSystemMemoryInfo()
    const available = availableMemoryKB(process.platform, info)
    if (!info.total || available === undefined) {
      return null
    }
    const totalBytes = info.total * KIB
    return { totalBytes, usedBytes: Math.max(0, totalBytes - available * KIB) }
  } catch {
    return null
  }
}

async function refreshDisk(dataPath: string): Promise<void> {
  if (!diskReading && performance.now() - diskReadAt >= DISK_READ_INTERVAL_MS) {
    diskReadAt = performance.now()
    diskReading = statfs(dataPath)
      .then(
        (stats) => {
          disk = {
            freeBytes: stats.bavail * stats.bsize,
            totalBytes: stats.blocks * stats.bsize
          }
        },
        () => {
          disk = null
        }
      )
      .finally(() => {
        diskReading = null
      })
  }
  if (diskReading) {
    // Why: a hung volume must not hold back CPU and RAM; its reading joins a later sample.
    await Promise.race([
      diskReading,
      new Promise((resolve) => setTimeout(resolve, CPU_FIRST_SPAN_MS))
    ])
  }
}
