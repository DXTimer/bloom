import type { Translate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import type { BloodMenuLine } from '#shared/blood-sidebar/blood-sidebar-window'
import type { UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import type { SidebarThread } from '../threads/thread-record'
import type { UnifiedThreadActions } from '../threads/unified/unified-threads-store'
import {
  CARD_LAYOUT_OPTIONS,
  GROUP_BY_OPTIONS,
  SORT_OPTIONS
} from '../worktree-list/controls/sidebar-workspace-option-items'
import { threadRuns } from './use-blood-rows'

/** A menu Blood draws, whose lines still act here. */
export type BloodMenuEntry = BloodMenuLine & {
  pick?: () => void
  /** Asks something in the Orca window, so that one has to come forward. */
  asks?: boolean
}

/** UnifiedThreadMenu's items. */
export function threadMenu(
  thread: SidebarThread,
  archived: boolean,
  actions: UnifiedThreadActions,
  t: Translate
): BloodMenuEntry[] {
  const markable = !archived && !thread.saved && (thread.unread || thread.latestEvent !== null)
  return [
    {
      label: thread.saved
        ? t('threads.reopenInNewTab', 'Open in a new tab')
        : t('components.sidebar.agentRowMenu.open', 'Open'),
      pick: () => actions.open(thread),
      asks: true
    },
    ...(markable
      ? [
          thread.unread
            ? {
                label: t('threads.markRead', 'Mark as read'),
                pick: () =>
                  appStoreActions.acknowledgeAgents([thread.paneKey], undefined, 'explicit')
              }
            : {
                label: t('threads.markUnread', 'Mark as unread'),
                pick: () => appStoreActions.unacknowledgeAgents([thread.paneKey])
              }
        ]
      : []),
    archived
      ? {
          label: t('threads.markNotDone', 'Mark as not done'),
          pick: () => actions.restore(thread.paneKey)
        }
      : {
          label: t('threads.markDone', 'Mark as done'),
          off: threadRuns(thread),
          pick: () => actions.archive(thread.paneKey)
        },
    { line: true },
    {
      label: t('threads.delete', 'Delete thread'),
      danger: true,
      pick: () => actions.remove(thread),
      asks: true
    }
  ]
}

function saveView(patch: Partial<UnifiedSidebarView>): void {
  const saved = useAppStore.getState().settings?.unifiedSidebarView
  void appStoreActions.updateSettings({ unifiedSidebarView: { ...saved, ...patch } })
}

/** The thread list's own view options: UnifiedSidebarOptionItems without its submenus. */
export function viewMenu(view: UnifiedSidebarView, t: Translate): BloodMenuEntry[] {
  const choices = <Id extends string>(
    options: readonly { id: string; label: string }[],
    ids: readonly Id[],
    value: Id,
    save: (id: Id) => void
  ): BloodMenuEntry[] =>
    ids.flatMap((id) => {
      const option = options.find((each) => each.id === id)
      return option ? [{ label: option.label, checked: id === value, pick: () => save(id) }] : []
    })
  const title = (label: string): BloodMenuEntry => ({ label, off: true })
  return [
    title(t('auto.components.sidebar.SidebarWorkspaceOptionsMenu.dc0bb670bc', 'Group by')),
    ...choices(GROUP_BY_OPTIONS, ['none', 'repo'], view.threadGroupBy, (threadGroupBy) =>
      saveView({ threadGroupBy })
    ),
    { line: true },
    title(t('auto.components.sidebar.SidebarWorkspaceOptionsMenu.7bada3b1ab', 'Sort by')),
    ...choices(SORT_OPTIONS, ['smart', 'recent', 'name'], view.threadSortBy, (threadSortBy) =>
      saveView({ threadSortBy })
    ),
    { line: true },
    title(t('sidebar.unified.rows', 'Rows')),
    ...choices(CARD_LAYOUT_OPTIONS, ['compact', 'detailed'], view.threadRows, (threadRows) =>
      saveView({ threadRows })
    ),
    { line: true },
    {
      label: t('sidebar.unified.plainTerminals', 'Plain terminals'),
      checked: view.plainTerminals,
      pick: () => saveView({ plainTerminals: !view.plainTerminals })
    }
  ]
}
