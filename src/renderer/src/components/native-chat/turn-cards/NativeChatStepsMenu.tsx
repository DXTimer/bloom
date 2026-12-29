import { SlidersHorizontal } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '../../ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../ui/tooltip'
import type { NativeChatStepsView } from '../../../../../shared/native-chat/settings/native-chat-appearance-settings'
import { writeNativeChatAppearance } from '../appearance/native-chat-appearance-write'
import { useNativeChatStepsView } from './use-native-chat-turn-cards'

/** Chooses how much the Execution card lists, for every chat. */
export function NativeChatStepsMenu(): React.JSX.Element {
  const t = useTranslate()
  const view = useNativeChatStepsView()
  const label = t('studio.chat.stepsSettings', 'Execution settings')
  const options: { value: NativeChatStepsView; label: string }[] = [
    { value: 'simple', label: t('studio.chat.stepsSimple', 'Simple') },
    { value: 'detailed', label: t('studio.chat.stepsDetailed', 'Detailed') }
  ]
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-xs" aria-label={label}>
              <SlidersHorizontal className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t('studio.chat.stepsShown', 'Steps')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={view ?? 'simple'}>
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              onSelect={() => {
                void writeNativeChatAppearance((current) => ({ ...current, steps: option.value }))
              }}
            >
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
