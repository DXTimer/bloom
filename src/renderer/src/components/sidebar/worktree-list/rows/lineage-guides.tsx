import React from 'react'
import type { LineageRail, LineageRowGuides } from '../listing/lineage-row-projection'

// Why: the card's title row center; single-line cards override it in CSS via :has().
const TITLE_CENTER = 'var(--worktree-lineage-title-center, 16px)'
// Why: starts the stem just under the parent's status-lane icon instead of crossing it.
const STEM_TOP_BELOW_TITLE = '12px'

function railXs(rail: LineageRail | null): number[] {
  const xs: number[] = []
  for (let node = rail; node; node = node.next) {
    xs.push(node.x)
  }
  return xs
}

/** From a bot's chat, whose icon it starts under, past the worker lines to each one the chat started. */
export function StarterGuide({
  branch,
  goesOn,
  reach = 8
}: {
  /** The chat started this line. */
  branch: boolean
  /** It started one below it as well. */
  goesOn: boolean
  /** How far in from the lines' left edge it ends; a line without an icon starts further on. */
  reach?: number
}): React.JSX.Element | null {
  return branch || goesOn ? (
    <span
      aria-hidden="true"
      data-worktree-lineage-guides=""
      className="pointer-events-none absolute -top-1 bottom-0 -left-1"
      style={{ width: reach + 4 }}
    >
      {goesOn ? (
        <span data-worktree-lineage-guide="rail" className="absolute inset-y-0 left-0 w-px" />
      ) : null}
      {branch ? (
        <span
          data-worktree-lineage-guide={goesOn ? 'rail' : 'branch'}
          className={
            goesOn
              ? 'absolute top-4 right-0 left-px h-px'
              : 'absolute inset-x-0 top-0 h-4.25 rounded-bl-[6px] border-b border-l'
          }
        />
      ) : null}
    </span>
  ) : null
}

/** Tree connectors for one row; virtual rows paint only their own slice. */
export function LineageGuides({
  guides,
  before,
  height,
  hidden,
  rowLeft = 0
}: {
  guides: LineageRowGuides
  before: number
  height?: number
  hidden: boolean
  rowLeft?: number
}): React.JSX.Element | null {
  if (hidden) {
    return null
  }

  const titleCenter = `calc(${before}px + ${TITLE_CENTER})`
  const { branch } = guides
  return (
    <div
      aria-hidden="true"
      data-worktree-lineage-guides=""
      className={
        height !== undefined
          ? 'pointer-events-none absolute inset-x-0 top-0 overflow-hidden'
          : 'pointer-events-none absolute inset-0'
      }
      style={height !== undefined ? { height } : undefined}
    >
      {railXs(guides.rails).map((x) => (
        <span
          key={x}
          data-worktree-lineage-guide="rail"
          className="absolute top-0 bottom-0 w-px"
          style={{ left: x - rowLeft }}
        />
      ))}
      {branch && !branch.last && (
        <>
          <span
            data-worktree-lineage-guide="rail"
            className="absolute top-0 bottom-0 w-px"
            style={{ left: branch.x - rowLeft }}
          />
          {/* Why: a tee, not an elbow, so translucent strokes never overlap and double up. */}
          <span
            data-worktree-lineage-guide="rail"
            className="absolute h-px"
            style={{
              left: branch.x - rowLeft + 1,
              width: branch.to - branch.x - 1,
              top: titleCenter
            }}
          />
        </>
      )}
      {branch?.last && (
        <span
          data-worktree-lineage-guide="branch"
          className="absolute top-0 rounded-bl-[6px] border-b border-l"
          style={{
            left: branch.x - rowLeft,
            width: branch.to - branch.x,
            height: `calc(${titleCenter} + 1px)`
          }}
        />
      )}
      {guides.stem !== null && (
        <span
          data-worktree-lineage-guide="stem"
          className="absolute bottom-0 w-px"
          style={{
            left: guides.stem - rowLeft,
            top: `calc(${titleCenter} + ${STEM_TOP_BELOW_TITLE})`
          }}
        />
      )}
    </div>
  )
}
