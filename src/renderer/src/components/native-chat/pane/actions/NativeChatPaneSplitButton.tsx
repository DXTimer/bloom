import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { Columns2, Rows2 } from 'lucide-react'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { observeElementResize } from '@/lib/dom/shared-resize-observer'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { tabGroupBody } from '@/components/tab-group/retained-pane/tab-group-body-geometry'
import { smartPaneSplitSide } from '@/lib/pane-manager/pane-layout/smart-pane-split'

export function NativeChatPaneSplitButton({
  groupId,
  focused,
  onSplitRight,
  onSplitDown
}: {
  groupId: string
  focused: boolean
  onSplitRight: () => void
  onSplitDown: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [side, setSide] = useState<ReturnType<typeof smartPaneSplitSide>>('right')
  useLayoutEffect(() => {
    // In the tab row the button stands outside its chat, which fills the group's body.
    const pane =
      buttonRef.current?.closest('[data-native-chat-root="true"]') ?? tabGroupBody(groupId)
    if (!pane) {
      return undefined
    }
    const updateSide = (): void => setSide(smartPaneSplitSide(pane.getBoundingClientRect()))
    updateSide()
    return observeElementResize(pane, updateSide)
  }, [groupId])
  const splitRight = side === 'right'
  const SplitIcon = splitRight ? Columns2 : Rows2
  const label = splitRight
    ? t('components.native-chat.splitRight', 'Split Right')
    : t('components.native-chat.splitDown', 'Split Down')
  const shortcutCombos = useShortcutKeyComboDetails(
    splitRight ? 'terminal.splitRight' : 'terminal.splitDown'
  )
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={buttonRef}
          type="button"
          variant="pane-title"
          size="icon-xs"
          aria-label={label}
          data-contextual-tour-target={focused ? 'chat-pane-split-target' : undefined}
          onClick={(event) => {
            event.stopPropagation()
            if (splitRight) {
              onSplitRight()
            } else {
              onSplitDown()
            }
          }}
        >
          <SplitIcon className="size-3" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        <span className="inline-flex items-center gap-1.5">
          <span>
            {label}
            {shortcutCombos.length > 0 ? ': ' : null}
          </span>
          {shortcutCombos.map((shortcut, index) => (
            <Fragment key={JSON.stringify([shortcut.keys, shortcut.doubleTap])}>
              {index > 0 ? <span>{', '}</span> : null}
              <ShortcutKeyCombo
                keys={shortcut.keys}
                doubleTap={shortcut.doubleTap}
                className="gap-0.5"
                size="compact"
              />
            </Fragment>
          ))}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}
