import { useEffect, useState } from 'react'
import { botRefKey, type BotRef } from '@/lib/bot-hosts'
import type { BotItem, BotItemEvent } from '#shared/bots/items/bot-items'
import { showBotItem } from './use-bot-items'

type Read = { lastEventId: string; comment: BotItemEvent | null }

// The cards opened last, so going over the rows again reads nothing twice.
const KEPT = 50
const reads = new Map<string, Read>()

function keep(key: string, read: Read): void {
  reads.delete(key)
  reads.set(key, read)
  const oldest = reads.keys().next().value
  if (reads.size > KEPT && oldest !== undefined) {
    reads.delete(oldest)
  }
}

const hasWords = ({ kind, data }: BotItemEvent): boolean =>
  kind === 'commented' && typeof data.text === 'string' && data.text.trim() !== ''

/** An item's newest comment, read as its card opens; `waits` until the first read is in or failed. */
export function useBotItemLastComment(
  bot: BotRef,
  { uid, lastEventId }: Pick<BotItem, 'uid' | 'lastEventId'>
): { comment: BotItemEvent | null; waits: boolean } {
  const { hostId, id } = bot
  const key = `${botRefKey(bot)}\0${uid}`
  const [read, setRead] = useState<Read | 'failed' | null>(() => reads.get(key) ?? null)
  const current = read === 'failed' ? null : read
  const isCurrent = current?.lastEventId === lastEventId
  useEffect(() => {
    if (isCurrent) {
      return
    }
    let live = true
    showBotItem({ hostId, id }, uid, { newest: true, eventsOnly: true }).then(
      ({ events }) => {
        const next = { lastEventId, comment: events.findLast(hasWords) ?? null }
        keep(key, next)
        if (live) {
          setRead(next)
        }
      },
      (error: unknown) => {
        console.warn('[bots] items: reading the last comment failed', error)
        if (live) {
          setRead((old) => old ?? 'failed')
        }
      }
    )
    return () => {
      live = false
    }
  }, [hostId, id, uid, key, lastEventId, isCurrent])
  return { comment: current?.comment ?? null, waits: read === null }
}
