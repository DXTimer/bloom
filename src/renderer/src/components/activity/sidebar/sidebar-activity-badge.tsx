import { useTranslate } from '@/i18n/use-translate'

export type SidebarActivityCounts = { attention: number; working: number }

/** "Needs You: 3" / "Working: 2"; null when nothing is waiting or working, so the bell stays plain. */
export function useSidebarActivitySummary(counts: SidebarActivityCounts): string | null {
  const t = useTranslate()
  if (counts.attention > 0) {
    return `${t('dashboardPopout.bucket.attention', 'Needs You')}: ${counts.attention}`
  }
  if (counts.working > 0) {
    return `${t('dashboardPopout.bucket.working', 'Working')}: ${counts.working}`
  }
  return null
}

/** How many things need the owner, on the bell; work under way is only in the tooltip and this screen-reader text. */
export function SidebarActivityBadge({
  summary,
  counts
}: {
  summary: string | null
  counts: SidebarActivityCounts
}): React.JSX.Element | null {
  if (!summary) {
    return null
  }
  return (
    <>
      <span className="sr-only">{summary}</span>
      {counts.attention > 0 ? (
        <span
          aria-hidden
          data-activity-count=""
          className="pointer-events-none absolute -top-0.5 -right-0.5 rounded-[5px] bg-worktree-sidebar"
        >
          <span className="flex h-3.5 min-w-3.5 items-center justify-center rounded-[5px] bg-agent-question/15 px-1 text-3xs leading-none font-semibold text-agent-question-text tabular-nums">
            {counts.attention}
          </span>
        </span>
      ) : null}
    </>
  )
}
