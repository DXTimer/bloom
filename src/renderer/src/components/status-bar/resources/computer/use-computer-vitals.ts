import { useSyncExternalStore } from 'react'
import type { ComputerVitals } from '../../../../../../shared/diagnostics/computer-vitals'
import { useResourceViewVisible } from '../use-resource-view-visible'

const POLL_MS = 3_000

let vitals: ComputerVitals | null = null
let timer: number | null = null
const listeners = new Set<() => void>()

async function poll(): Promise<void> {
  const next = await window.api.memory.readComputerVitals().catch(() => null)
  if (listeners.size === 0) {
    return
  }
  vitals = next
  listeners.forEach((listener) => listener())
}

/** One poll for every reader in this window; it stops with the last of them. */
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (timer === null) {
    void poll()
    timer = window.setInterval(() => void poll(), POLL_MS)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer)
      timer = null
    }
  }
}

const subscribeNothing = (): (() => void) => () => {}
const readVitals = (): ComputerVitals | null => vitals

/** This computer's numbers, never those of a connected machine; a hidden window reads nothing. */
export function useComputerVitals(): ComputerVitals | null {
  const visible = useResourceViewVisible()
  return useSyncExternalStore(visible ? subscribe : subscribeNothing, readVitals)
}
