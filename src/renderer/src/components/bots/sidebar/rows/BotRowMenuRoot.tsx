import { useCallback, useContext, useRef } from 'react'
import { useComposedRefs } from 'radix-ui/internal'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { BotRowMenuScopeContext, type BotRowMenuScope } from './bot-row-menu-scope'

/** A bot row's `ContextMenu`, whose items can ask something beside the row. */
export function BotRowMenuRoot({
  onOpenChange,
  ...props
}: React.ComponentProps<typeof ContextMenu>): React.JSX.Element {
  const scope = useRef<BotRowMenuScope>({ row: null, opener: null })
  return (
    <BotRowMenuScopeContext value={scope}>
      <ContextMenu
        {...props}
        onOpenChange={(open) => {
          if (open) {
            scope.current.opener = document.activeElement
          }
          onOpenChange?.(open)
        }}
      />
    </BotRowMenuScopeContext>
  )
}

export function BotRowMenuTrigger({
  ref,
  ...props
}: React.ComponentProps<typeof ContextMenuTrigger>): React.JSX.Element {
  const scope = useContext(BotRowMenuScopeContext)
  const setRow = useCallback(
    (row: HTMLElement | null) => {
      if (scope) {
        scope.current.row = row
      }
    },
    [scope]
  )
  return <ContextMenuTrigger {...props} ref={useComposedRefs(ref, setRow)} />
}
