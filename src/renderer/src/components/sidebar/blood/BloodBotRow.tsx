import type { ComponentProps } from 'react'
import { BotFolderRow } from '@/components/bots/folders/BotFolderRow'
import { useBotGroupDelete } from '@/components/bots/groups/use-bot-group-delete'
import type { useReviewFolder } from '@/components/bots/sharing/use-review-folder'
import type { useBotWindowScopedLists } from '@/components/bots/hosts/bot-window-scope'
import { BotSidebarDragFrame } from '@/components/bots/sidebar/ordering/BotSidebarDragFrame'
import type { useBotSidebarReorder } from '@/components/bots/sidebar/ordering/use-bot-sidebar-reorder'
import { BotGroupRow } from '@/components/bots/sidebar/rows/BotGroupRow'
import { BotRow } from '@/components/bots/sidebar/rows/BotRow'
import { BotSidebarEntry } from '@/components/bots/sidebar/rows/BotSidebarEntry'
import type { useBotSidebarList } from '@/components/bots/sidebar/use-bot-sidebar-list'
import { botRefKey } from '@/lib/bot-hosts'
import type { BotGroup } from '#shared/bots/groups/bot-group'
import { botGroupMemberBots } from '#shared/bots/groups/bot-group-roster'

const nothing = (): void => {}

/** One of Orca's own rows, put together as SidebarBotsSectionContent.tsx does. */
export function BloodBotRow({
  entry,
  index,
  open,
  list,
  folderId,
  allBots,
  isActive,
  drag,
  onReview,
  onManageMembers,
  rename
}: {
  entry: ReturnType<typeof useBotSidebarList>['rows'][number]
  index: number
  /** Whether the Bots section is. */
  open: boolean
  list: ReturnType<typeof useBotSidebarList>
  folderId: string | undefined
  allBots: ReturnType<typeof useBotWindowScopedLists>['allBots']
  isActive: boolean
  /** Null while nothing can be dragged. */
  drag: ReturnType<typeof useBotSidebarReorder> | null
  onReview: ReturnType<typeof useReviewFolder>
  onManageMembers: (group: BotGroup) => void
  rename: Pick<ComponentProps<typeof BotRow>, 'beginRename' | 'onBeginRenameConsumed'> | undefined
}): React.JSX.Element {
  const deleteGroup = useBotGroupDelete()
  if (entry.kind === 'folder') {
    const canDrag =
      drag && ((list.grouped?.rootIds.length ?? 0) > 1 || window.api?.ownership?.dropTarget)
    return (
      <BotFolderRow
        row={entry}
        permissions={list.permissions}
        onReview={(asked) => void onReview(asked)}
        filtered={entry.folder.keys.some((key) => list.savedIds.has(key))}
        dragging={drag?.state.draggingGroupId === entry.id}
        onPointerDown={canDrag ? (event) => drag.onHandlePointerDown(event, entry.id) : undefined}
      />
    )
  }
  const dragIndex = drag ? index - list.topCount : undefined
  const bot = entry.kind === 'bot' && {
    bot: entry.bot,
    home: entry.home,
    asks: list.permissions.get(botRefKey(entry.bot))?.length ?? 0,
    isActive,
    onOpen: nothing,
    ...rename
  }
  const row = bot ? (
    open ? (
      <BotSidebarEntry {...bot} dragIndex={dragIndex} />
    ) : (
      // Out of sight, a bot's chats are not read.
      <BotRow {...bot} />
    )
  ) : entry.kind === 'group' ? (
    <BotSidebarDragFrame id={entry.id} dragIndex={dragIndex}>
      <BotGroupRow
        group={entry.group}
        home={entry.home}
        members={botGroupMemberBots(entry.group, allBots)}
        isActive={isActive}
        onOpen={nothing}
        onManageMembers={() => onManageMembers(entry.group)}
        onDelete={() => void deleteGroup(entry.group)}
        dragHandle={drag !== null}
        {...rename}
      />
    </BotSidebarDragFrame>
  ) : null
  return (
    <div data-bot-parent-folder={folderId} className={folderId && 'pl-3'}>
      {row}
    </div>
  )
}
