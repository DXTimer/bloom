import type {
  BotSidebarRowSelection,
  BotSidebarSelectionEntry
} from '@/components/bots/sidebar/ordering/use-bot-sidebar-selection'

const nothing = (): void => {}
/** Blood has no way yet to select several bots. */
const NO_ENTRIES: readonly BotSidebarSelectionEntry[] = []
const ROW: BotSidebarRowSelection = {
  isMultiSelected: false,
  isBatchSelection: false,
  onSelectionGesture: () => false,
  onContextMenuSelect: () => NO_ENTRIES,
  onClearSelection: nothing
}
export const notSelected = (): BotSidebarRowSelection => ROW
export const NOT_SELECTED = { selectedEntries: NO_ENTRIES, clearSelection: nothing }
