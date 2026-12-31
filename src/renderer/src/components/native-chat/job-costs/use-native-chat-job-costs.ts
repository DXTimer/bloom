import { useEffect, useState } from 'react'
import type { JobCost } from '#shared/job-costs/job-cost'
import { isRefusedByHost } from '#shared/older-versions/hosts-before'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { useAppStoreKeyWhen } from '@/store/use-app-store-keys'

/** A turn's record opens shortly after the chat shows working. */
const READ_WHILE_WORKING_MS = [0, 3_000]
/** The host counts again after these moments (`COUNT_AFTER_MS`), when an agent's late figures are in. */
const READ_AT_REST_MS = [0, 2_500, 18_000]
/** A worker can finish without waking its chat. */
const REREAD_RUNNING_MS = 30_000

const NONE: readonly JobCost[] = []

/** The jobs begun in this chat, read again as its turns start and end; none from an older host. */
export function useNativeChatJobCosts({
  target,
  sessionId,
  active,
  isWorking
}: {
  target: RuntimeClientTarget
  sessionId: string
  /** Shown, with the line switched on. */
  active: boolean
  isWorking: boolean
}): readonly JobCost[] {
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const chat = `${environmentId ?? ''}\u0000${sessionId}`
  const [read, setRead] = useState({ chat, jobs: NONE })
  // A newer reading of the limits can turn tokens into a share.
  const limitsReadAt = useAppStoreKeyWhen(
    active && !isWorking,
    'rateLimits',
    ({ claude, codex }) => `${claude?.updatedAt ?? 0}:${codex?.updatedAt ?? 0}`,
    ''
  )
  useEffect(() => {
    if (!active) {
      return
    }
    const host: RuntimeClientTarget =
      environmentId === null ? { kind: 'local' } : { kind: 'environment', environmentId }
    const timers = new Set<number>()
    let ended = false
    let newest = 0
    const readIn = (delay: number, last: boolean): void => {
      const timer = window.setTimeout(async () => {
        timers.delete(timer)
        newest += 1
        const order = newest
        try {
          const { jobs } = await callRuntimeRpc(
            host,
            'jobCosts.chat',
            { sessionId },
            { background: true }
          )
          if (ended || order !== newest) {
            return
          }
          setRead((held) =>
            held.chat === chat && JSON.stringify(held.jobs) === JSON.stringify(jobs)
              ? held
              : { chat, jobs }
          )
          if (last && jobs.some((job) => job.running)) {
            readIn(REREAD_RUNNING_MS, true)
          }
        } catch (error) {
          if (isRefusedByHost(error)) {
            ended = true
            timers.forEach(window.clearTimeout)
          }
        }
      }, delay)
      timers.add(timer)
    }
    const delays = isWorking ? READ_WHILE_WORKING_MS : READ_AT_REST_MS
    delays.forEach((delay, index) => readIn(delay, !isWorking && index === delays.length - 1))
    return () => {
      ended = true
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [active, chat, environmentId, isWorking, limitsReadAt, sessionId])
  return read.chat === chat ? read.jobs : NONE
}
