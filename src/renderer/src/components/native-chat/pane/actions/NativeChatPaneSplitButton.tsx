import { Fragment, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Columns2, Rows2 } from 'lucide-react'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { Button } from '@/components/ui/button'
import { CHAT_SPLIT_BUTTONS_ATTRIBUTE } from '@/components/tab-group/panel/pane-actions-slot'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { observeElementResize } from '@/lib/dom/shared-resize-observer'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { smartPaneSplitSide } from '@/lib/pane-manager/pane-layout/smart-pane-split'

type SplitSide = ReturnType<typeof smartPaneSplitSide>
type SplitActions = { focused: boolean; onSplitRight: () => void; onSplitDown: () => void }

/** One button that splits the longer side of the pane, for a pane that draws it over its own corner. */
export function NativeChatPaneSplitButton(actions: SplitActions): React.JSX.Element {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [side, setSide] = useState<SplitSide>('right')
  useLayoutEffect(() => {
    const pane = buttonRef.current?.closest('[data-native-chat-root="true"]')
    if (!pane) {
      return undefined
    }
    const updateSide = (): void => setSide(smartPaneSplitSide(pane.getBoundingClientRect()))
    updateSide()
    return observeElementResize(pane, updateSide)
  }, [])
  return <SplitButton {...actions} side={side} buttonRef={buttonRef} tourTarget />
}

/** Both directions, each always in its own place. A narrow tab row has them in its menu instead. */
export function NativeChatPaneSplitButtons(actions: SplitActions): React.JSX.Element {
  return (
    <div {...{ [CHAT_SPLIT_BUTTONS_ATTRIBUTE]: '' }} className="flex items-center gap-1">
      <SplitButton {...actions} side="right" tourTarget />
      <SplitButton {...actions} side="bottom" />
    </div>
  )
}

function SplitButton({
  side,
  focused,
  onSplitRight,
  onSplitDown,
  buttonRef,
  tourTarget = false
}: SplitActions & {
  side: SplitSide
  buttonRef?: RefObject<HTMLButtonElement | null>
  tourTarget?: boolean
}): React.JSX.Element {
  const t = useTranslate()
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
          data-contextual-tour-target={focused && tourTarget ? 'chat-pane-split-target' : undefined}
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
