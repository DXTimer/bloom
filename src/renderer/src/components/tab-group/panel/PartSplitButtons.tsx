import { useLayoutEffect, useRef, useState } from 'react'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { observeElementResize } from '@/lib/dom/shared-resize-observer'
import { isStructuredTab } from '../../../../../shared/agent-session/view/structured-agent-session-tab'
import { SplitButton } from '../../native-chat/pane/actions/NativeChatPaneSplitButton'
import { paneHeaderButtonShown } from '../../pane-header/PaneHeaderButtons'
import { partRoom } from '../part-room'
import { splitPart } from '../split-part'
import { SPLIT_BUTTONS_ATTRIBUTE } from './pane-actions-slot'

/** What shows in a part. The split shortcuts split a chat or an empty part; a terminal splits inside itself. */
export function usePartContent(worktreeId: string, groupId: string): 'chat' | 'empty' | 'other' {
  return useAppStoreFields(['groupsByWorktree', 'unifiedTabsByWorktree'], (state) => {
    const group = state.groupsByWorktree[worktreeId]?.find((entry) => entry.id === groupId)
    const tab = state.unifiedTabsByWorktree[worktreeId]?.find(
      (entry) => entry.groupId === groupId && entry.id === group?.activeTabId
    )
    return !tab ? 'empty' : isStructuredTab(tab) ? 'chat' : 'other'
  })
}

/** The two split buttons every part has in its tab row, whatever shows in it. */
export function PartSplitButtons({
  worktreeId,
  groupId,
  isFocused
}: {
  worktreeId: string
  groupId: string
  isFocused: boolean
}): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null)
  const shown = useAppStoreKey('settings', (settings) => paneHeaderButtonShown(settings, 'split'))
  const [canSplitRight, setCanSplitRight] = useState(true)
  const [canSplitDown, setCanSplitDown] = useState(true)
  const content = usePartContent(worktreeId, groupId)
  useLayoutEffect(() => {
    const part = ref.current?.closest('[data-tab-group-strip-id]')?.parentElement
    if (!shown || !part) {
      return undefined
    }
    const measure = (): void => {
      const box = part.getBoundingClientRect()
      // A hidden workspace has no size to judge by.
      if (box.width > 0) {
        const room = partRoom(box)
        setCanSplitRight(room.right)
        setCanSplitDown(room.down)
      }
    }
    measure()
    return observeElementResize(part, measure)
  }, [shown])
  if (!shown) {
    return null
  }
  const shared = {
    focused: isFocused,
    showsShortcut: content !== 'other',
    onSplitRight: () => splitPart(worktreeId, groupId, 'right'),
    onSplitDown: () => splitPart(worktreeId, groupId, 'down')
  }
  return (
    <div
      ref={ref}
      {...{ [SPLIT_BUTTONS_ATTRIBUTE]: '' }}
      className="flex shrink-0 items-center gap-1"
    >
      <SplitButton
        {...shared}
        side="right"
        hasRoom={canSplitRight}
        tourTarget={content === 'chat'}
      />
      <SplitButton {...shared} side="bottom" hasRoom={canSplitDown} />
    </div>
  )
}
