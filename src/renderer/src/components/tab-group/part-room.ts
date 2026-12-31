import type { TabGroupLayoutNode } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../shared/workspace/identity/floating-workspace-id'

export type PartSplitDirection = 'right' | 'down'

/** The smallest a part gets by splitting or resizing: a tab, its buttons and a message box still fit. */
export const MIN_PART_WIDTH = 240
export const MIN_PART_HEIGHT = 200
/** `--look-gap`, the space between two parts. */
const PART_GAP = 8

export type PartRoom = Record<PartSplitDirection, boolean>

/** In which directions both halves of a part of this size keep the smallest size. */
export function partRoom({ width, height }: Pick<DOMRectReadOnly, 'width' | 'height'>): PartRoom {
  return {
    right: width >= 2 * MIN_PART_WIDTH + PART_GAP,
    down: height >= 2 * MIN_PART_HEIGHT + PART_GAP
  }
}

/** The small Terminal panel splits as it always did. */
export function hasSmallestPartSize(worktreeId: string): boolean {
  return worktreeId !== FLOATING_TERMINAL_WORKTREE_ID
}

/** What a side of a split needs along `axis`, so that no part in it gets below the smallest size. */
export function smallestSideSize(
  node: TabGroupLayoutNode,
  axis: 'horizontal' | 'vertical'
): number {
  if (node.type === 'leaf') {
    return axis === 'horizontal' ? MIN_PART_WIDTH : MIN_PART_HEIGHT
  }
  const first = smallestSideSize(node.first, axis)
  const second = smallestSideSize(node.second, axis)
  if (node.direction !== axis) {
    return Math.max(first, second)
  }
  const ratio = node.ratio ?? 0.5
  return Math.max(first / ratio, second / (1 - ratio)) + PART_GAP
}
