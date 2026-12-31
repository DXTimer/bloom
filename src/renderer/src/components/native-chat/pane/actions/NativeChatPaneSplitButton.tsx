import { Fragment, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Columns2, Rows2 } from 'lucide-react'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { partTooSmallReason } from '@/components/tab-group/split-part'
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

export function SplitButton({
  side,
  focused,
  onSplitRight,
  onSplitDown,
  buttonRef,
  tourTarget = false,
  hasRoom = true,
  showsShortcut = true
}: SplitActions & {
  side: SplitSide
  buttonRef?: RefObject<HTMLButtonElement | null>
  tourTarget?: boolean
  /** False dims the button, and its tooltip says why. */
  hasRoom?: boolean
  /** False where the split shortcut does something else, as in a terminal. */
  showsShortcut?: boolean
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
  const shortcuts = showsShortcut ? shortcutCombos : []
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={buttonRef}
          type="button"
          variant="pane-title"
          size="icon-xs"
          aria-label={label}
          aria-disabled={hasRoom ? undefined : true}
          data-contextual-tour-target={focused && tourTarget ? 'chat-pane-split-target' : undefined}
          onClick={(event) => {
            event.stopPropagation()
            if (!hasRoom) {
              return
            }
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
        {hasRoom ? (
          <span className="inline-flex items-center gap-1.5">
            <span>
              {label}
              {shortcuts.length > 0 ? ': ' : null}
            </span>
            {shortcuts.map((shortcut, index) => (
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
        ) : (
          partTooSmallReason(splitRight ? 'right' : 'down', t)
        )}
      </TooltipContent>
    </Tooltip>
  )
}
