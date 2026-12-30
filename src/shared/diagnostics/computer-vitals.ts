/** The whole computer's CPU, RAM and disk; a part that could not be read is null, never zero. */
export type ComputerVitals = {
  cpuPercent: number | null
  memory: { usedBytes: number; totalBytes: number } | null
  disk: { freeBytes: number; totalBytes: number } | null
}
