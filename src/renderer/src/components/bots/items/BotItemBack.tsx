// The way back to the list, on the item's title line; an item with no title yet has a row of its own.
import { createContext, useContext } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import { BotAvatar } from '../avatars/BotAvatar'

/** `owner`: whose item it is, named where a group's list opened it. Null where nothing is behind the item. */
export const BotItemBackContext = createContext<{ onBack: () => void; owner: Bot | null } | null>(
  null
)

export function BotItemBackButton(): React.JSX.Element | null {
  const t = useTranslate()
  const back = useContext(BotItemBackContext)
  if (!back) {
    return null
  }
  const label = t('bots.items.view.back', 'Back to Home')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          className="-ml-1.5 shrink-0"
          aria-label={label}
          onClick={back.onBack}
        >
          <ArrowLeft />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function BotItemOwnerName(): React.JSX.Element | null {
  const owner = useContext(BotItemBackContext)?.owner
  return owner ? (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-foreground">
      <BotAvatar bot={owner} className="size-4 shrink-0 rounded-full text-[9px]" />
      <span className="min-w-0 truncate">{owner.name}</span>
    </span>
  ) : null
}
