import { selectStartPageShown } from '@/store/slices/ui/start-page-state'
import { useAppStoreFieldsWhen } from '@/store/use-app-store-keys'

/** Whether the main area shows a split, whose parts are cards of their own instead of one card around them. */
export function useSplitCards(workbenchVisible: boolean): boolean {
  return useAppStoreFieldsWhen(
    workbenchVisible,
    ['activeView', 'activeWorktreeId', 'layoutByWorktree', 'startPages'],
    (state) =>
      state.activeWorktreeId !== null &&
      state.layoutByWorktree[state.activeWorktreeId]?.type === 'split' &&
      !selectStartPageShown(state),
    false
  )
}
