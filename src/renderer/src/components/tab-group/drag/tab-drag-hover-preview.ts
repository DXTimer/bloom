import { useCallback, useRef, useState, type RefObject } from 'react'
import type { DragMoveEvent, DragOverEvent } from '@dnd-kit/core'
import { useAppStore } from '../../../store/index'
import type { useHoveredTabInsertion } from './tab-insertion'
import type { TabDragActivationSnapshot } from '../../../store/slices/tabs/tabs-slice-contract'
import { resolveDragPreviewTabId } from './tab-drag-preview-target'
import { getDragPointer } from './tab-drag-pointer'
import {
  resolveActivePaneColumnSplitTarget,
  type ActivePaneColumnSplitTarget,
  type TabGroupPanelGeometrySnapshot
} from './tab-group-panel-split-target'
import {
  isPaneDropData,
  isTabDragData,
  type TabDragItemData,
  type TabDropZone
} from './tab-drag-data'

export type HoveredTabDropTarget = {
  groupId: string
  zone: TabDropZone
  panelRect?: DOMRect
}

/** The part a tab moves into when it is dropped on its content, away from the edges. */
function otherPartUnderDrag(
  event: DragMoveEvent | DragOverEvent,
  geometry: TabGroupPanelGeometrySnapshot | null
): HoveredTabDropTarget | null {
  const dragged = event.active.data.current
  const over = event.over?.data.current
  if (!isTabDragData(dragged) || !isPaneDropData(over) || over.groupId === dragged.groupId) {
    return null
  }
  const panelRect = geometry?.byGroupId.get(over.groupId)?.bodyRect
  return panelRect ? { groupId: over.groupId, zone: 'center', panelRect } : null
}

/** Derive preview activation and pane-column targeting; keep insertion policy in the injected tabInsertion. */
export function useTabDragHoverPreview({
  worktreeId,
  preDragActivationSnapshotRef,
  dragGeometryRef,
  isTabOutsideRef,
  tabInsertion
}: {
  worktreeId: string
  preDragActivationSnapshotRef: RefObject<TabDragActivationSnapshot | null>
  dragGeometryRef: RefObject<TabGroupPanelGeometrySnapshot | null>
  isTabOutsideRef: RefObject<boolean>
  tabInsertion: ReturnType<typeof useHoveredTabInsertion>
}): {
  clear: () => void
  handleDragUpdate: (event: DragMoveEvent | DragOverEvent) => void
  hoveredDropTarget: HoveredTabDropTarget | null
} {
  const [hoveredDropTarget, setHoveredDropTarget] = useState<HoveredTabDropTarget | null>(null)
  const lastPreviewRef = useRef<{ groupId: string; tabId: string | null } | null>(null)
  const lastHoveredTabPreviewRef = useRef<{ groupId: string; tabId: string } | null>(null)

  const updateDragPreviewActivation = useCallback(
    (event: DragMoveEvent | DragOverEvent, activeData: TabDragItemData) => {
      const snapshot = preDragActivationSnapshotRef.current
      if (!snapshot) {
        return
      }

      const overData = event.over?.data.current
      if (isTabDragData(overData) && overData.unifiedTabId !== activeData.unifiedTabId) {
        lastHoveredTabPreviewRef.current = {
          groupId: overData.groupId,
          tabId: overData.unifiedTabId
        }
      }

      const preview = resolveDragPreviewTabId({
        activeDrag: activeData,
        overData,
        preDragActiveTabIdByGroup: snapshot.activeTabIdByGroup,
        lastHoveredTabPreview: lastHoveredTabPreviewRef.current
      })
      const lastPreview = lastPreviewRef.current
      if (lastPreview?.groupId === preview.groupId && lastPreview.tabId === preview.tabId) {
        return
      }
      lastPreviewRef.current = preview
      useAppStore.getState().previewDragActiveTab({
        worktreeId,
        groupId: preview.groupId,
        tabId: preview.tabId,
        activeGroupId: preview.groupId
      })
    },
    [preDragActivationSnapshotRef, worktreeId]
  )

  const updateHoveredDropTarget = useCallback(
    (splitTarget: ActivePaneColumnSplitTarget | HoveredTabDropTarget | null) => {
      if (!splitTarget) {
        setHoveredDropTarget((prev) => (prev === null ? prev : null))
        return
      }
      setHoveredDropTarget((prev) => {
        if (prev?.groupId === splitTarget.groupId && prev?.zone === splitTarget.zone) {
          return prev
        }
        return {
          groupId: splitTarget.groupId,
          zone: splitTarget.zone,
          panelRect: splitTarget.panelRect
        }
      })
    },
    []
  )

  const handleDragUpdate = useCallback(
    (event: DragMoveEvent | DragOverEvent) => {
      const activeData = event.active.data.current
      if (isTabDragData(activeData) && activeData.worktreeId === worktreeId) {
        updateDragPreviewActivation(event, activeData)
      }

      const state = useAppStore.getState()
      const splitTarget = isTabOutsideRef.current
        ? null
        : resolveActivePaneColumnSplitTarget({
            event,
            groupsByWorktree: state.groupsByWorktree,
            layoutByWorktree: state.layoutByWorktree,
            worktreeId,
            getDragPointer,
            geometry: dragGeometryRef.current
          })
      updateHoveredDropTarget(
        splitTarget ??
          (isTabOutsideRef.current ? null : otherPartUnderDrag(event, dragGeometryRef.current))
      )
      if (splitTarget || isTabOutsideRef.current) {
        tabInsertion.clear()
      } else {
        tabInsertion.update(event)
      }
    },
    [
      dragGeometryRef,
      isTabOutsideRef,
      tabInsertion,
      updateDragPreviewActivation,
      updateHoveredDropTarget,
      worktreeId
    ]
  )

  const clear = useCallback(() => {
    setHoveredDropTarget(null)
    lastPreviewRef.current = null
    lastHoveredTabPreviewRef.current = null
  }, [])

  return { clear, handleDragUpdate, hoveredDropTarget }
}
