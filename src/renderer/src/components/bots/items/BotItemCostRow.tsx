import { useEffect, useState } from 'react'
import type { BotItemJobCost } from '#shared/job-costs/job-cost'
import type { Bot } from '#shared/bot-types'
import type { BotItem } from '#shared/bots/items/bot-items'
import { useTranslate } from '@/i18n/use-translate'
import { botTarget } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { botItemWorkWords, jobCostWords } from '../../job-costs/job-cost-words'

const REREAD_RUNNING_MS = 30_000

/** Null while not read, with nothing counted yet, or from an older host. */
function useBotItemCost({ hostId }: Bot, { uid, lastEventId }: BotItem): BotItemJobCost | null {
  const [read, setRead] = useState<{ uid: string; cost: BotItemJobCost | null } | null>(null)
  const [reread, setReread] = useState(0)
  useEffect(() => {
    let ended = false
    const load = async (): Promise<void> => {
      try {
        const { cost } = await callRuntimeRpc(
          botTarget({ hostId }),
          'jobCosts.item',
          { itemUid: uid },
          { background: true }
        )
        if (!ended) {
          setRead({ uid, cost })
        }
      } catch {
        // An older or unreachable host tells no cost; the item shows without the row.
      }
    }
    void load()
    return () => {
      ended = true
    }
  }, [hostId, uid, lastEventId, reread])
  useEffect(() => {
    if (!read?.cost?.running) {
      return
    }
    const timer = window.setTimeout(() => setReread((count) => count + 1), REREAD_RUNNING_MS)
    return () => window.clearTimeout(timer)
  }, [read])
  return read?.uid === uid ? read.cost : null
}

/** What every job on this item used together. */
export function BotItemCostRow({ bot, item }: { bot: Bot; item: BotItem }) {
  const cost = useBotItemCost(bot, item)
  return cost && <BotItemCost cost={cost} />
}

export function BotItemCost({ cost }: { cost: BotItemJobCost }): React.JSX.Element {
  const t = useTranslate()
  const words = jobCostWords(cost, t)
  return (
    <>
      <dt className="leading-[18px] text-muted-foreground">{t('bots.items.field.cost', 'Cost')}</dt>
      <dd className="leading-[18px] text-foreground [overflow-wrap:anywhere]">
        {cost.running ? t('jobCosts.item.soFar', '{{cost}} so far', { cost: words }) : words}
        <span className="block text-muted-foreground">{botItemWorkWords(cost, t)}</span>
        {cost.ownPartShared ? (
          <span className="block text-muted-foreground">
            {t(
              'jobCosts.item.shared',
              'Some jobs also served other items: of those only this item’s own workers count.'
            )}
          </span>
        ) : null}
      </dd>
    </>
  )
}
