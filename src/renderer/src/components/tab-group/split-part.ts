import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { getTabGroupPanelRect } from './drag/tab-group-panel-split-target'
import { partRoom, type PartSplitDirection } from './part-room'

/** Puts an empty part, where the person picks what opens, beside or under this one. */
export function splitPart(
  worktreeId: string,
  groupId: string,
  direction: PartSplitDirection
): void {
  const rect = getTabGroupPanelRect(groupId, worktreeId)
  if (rect && !partRoom(rect)[direction]) {
    toast(partTooSmallReason(direction), { id: 'part-too-small' })
    return
  }
  const store = useAppStore.getState()
  store.createEmptySplitGroup(worktreeId, groupId, direction, { landing: true, activate: true })
  store.recordFeatureInteraction('tab-splits')
}

export function partTooSmallReason(
  direction: PartSplitDirection,
  t: typeof translate = translate
): string {
  return direction === 'right'
    ? t('components.tabGroup.split.tooNarrow', 'Too narrow to split side by side')
    : t('components.tabGroup.split.tooLow', 'Too low to split top and bottom')
}
