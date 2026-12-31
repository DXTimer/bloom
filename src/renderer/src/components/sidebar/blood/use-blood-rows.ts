import { useMemo, useRef } from 'react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { openHeaderCreateComposer } from '@/lib/workspace/creation/header-create-workspace-target'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey, useAppStoreKeyWhen } from '@/store/use-app-store-keys'
import type { UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import { PROJECTS_SECTION_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { openWorkspaceCreationComposerWithTourHandoff } from '../../contextual-tours/workspace-creation-tour-handoff'
import type { SidebarThread } from '../threads/thread-record'
import { isThreadRunning } from '../threads/unified/thread-archive-rule'
import {
  ARCHIVED_GROUP_KEY,
  NO_PROJECT_MORE_KEY,
  type ThreadListRow
} from '../threads/unified/unified-thread-rows'
import {
  useUnifiedThreads,
  type UnifiedThreadActions
} from '../threads/unified/unified-threads-store'
import { useListedThreads } from '../threads/unified/use-listed-threads'
import { useThreadListCollapse } from '../threads/unified/use-thread-list-collapse'
import { useThreadListRows } from '../threads/unified/use-thread-list-rows'
import { useCurrentThreads } from '../threads/unified/use-current-threads'
import { snoozeWakeLabel } from '../threads/snooze/snooze-presets'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { getWorktreeExecutionHostId } from '#shared/execution-host/execution-host'
import { pendingCreationTitle } from '@/lib/workspace/creation/pending-worktree-creation'
import type { BloodMenuSubject } from './BloodMenu'
import { resolveRepoMarkAppearances } from '#shared/repository/appearance/repo-mark-appearance'
import { buildBloodRows, type BloodPlace, type BloodRows } from './blood-feed'
import type { BloodLook } from './blood-look'
import { BLOOD_TOLD, type BloodTold } from './blood-surface'
import { useBloodProjects, type BloodProjectTools } from './use-blood-projects'

let measuring: CanvasRenderingContext2D | null = null
/** How wide the page draws a name or a title. */
export function measureName(name: string, size = 13): number {
  measuring ??= document.createElement('canvas').getContext('2d')
  if (!measuring) {
    return 0
  }
  measuring.font = `600 ${size}px Geist, sans-serif`
  measuring.letterSpacing = '0.01em'
  return measuring.measureText(name).width
}

const EMPTY_HOSTED_REVIEWS: ReturnType<typeof useAppStore.getState>['hostedReviewCache'] = {}
const EMPTY_PRS: ReturnType<typeof useAppStore.getState>['prCache'] = {}
const identity = <T>(value: T): T => value

const threadRuns = ({ paneKey }: SidebarThread): boolean =>
  isThreadRunning(useAppStore.getState().agentStatusByPaneKey.projection, paneKey)

/** The same rows, each with its thread as it is now. */
function useCurrentRows(rows: readonly ThreadListRow[]): readonly ThreadListRow[] {
  const listed = useMemo(
    () => rows.flatMap((row) => (row.kind === 'thread' ? [row.thread] : [])),
    [rows]
  )
  const threads = useCurrentThreads(listed)
  return useMemo(() => {
    let at = 0
    return rows.map((row) =>
      row.kind === 'thread' ? { ...row, thread: threads[at++] ?? row.thread } : row
    )
  }, [rows, threads])
}

function openPlace(place: BloodPlace, repoOf: ReturnType<typeof useListedThreads>['repoOf']): void {
  if (place.kind === 'pending') {
    appStoreActions.leaveStartPage()
    appStoreActions.setActivePendingWorktreeCreation(place.creationId)
    appStoreActions.updatePendingWorktreeCreation(place.creationId, { loaderVisible: true })
    appStoreActions.setActiveView('terminal')
    return
  }
  const { worktree } = place
  activateAndRevealWorkspace(worktree.id, {
    executionHostId: getWorktreeExecutionHostId(worktree, repoOf(worktree)),
    revealInSidebar: false
  })
}

/** What Blood shows and what its clicks do, the same in both layouts. */
export function useBloodRows(
  actions: UnifiedThreadActions,
  view: UnifiedSidebarView,
  look: BloodLook
): {
  shown: BloodRows
  steppable: readonly SidebarThread[]
  frontKey: string | undefined
  /** Handles everything but the menus, which each layout opens its own way. */
  answer: (told: BloodTold) => void
  /** The menu a click asks for, if it asks for one. */
  menuOf: (told: BloodTold) => BloodMenuSubject | null
  projects: BloodProjectTools
  /** What the hover cards tell about. */
  cards: Pick<ReturnType<typeof useListedThreads>, 'repoOf' | 'namesHomeHosts'> & {
    rows: readonly ThreadListRow[]
  }
} {
  const t = useTranslate()
  const locale = useIntlLocale()
  const list = useListedThreads(view.threadGroupBy, view.projectName)
  const { rows: listed, build, frontKey, toggleMore } = useThreadListRows(list, view)
  const collapse = useThreadListCollapse(listed, build)
  const rows = useCurrentRows(listed)
  const records = useUnifiedThreads((state) => state.records)
  const creations = useAppStoreKey('pendingWorktreeCreations')
  const repos = useAppStoreKey('repos')
  const projects = useBloodProjects(list.repoMap)
  const open = useAppStoreKey(
    'collapsedGroups',
    (groups) => !groups.has(PROJECTS_SECTION_GROUP_KEY)
  )
  const hostedReviewCache = useAppStoreKeyWhen(
    view.reviews,
    'hostedReviewCache',
    identity,
    EMPTY_HOSTED_REVIEWS
  )
  const prCache = useAppStoreKeyWhen(view.reviews, 'prCache', identity, EMPTY_PRS)
  // New text only when a minute passes, so an idle sidebar stays asleep.
  const now = useNowSnapshot(30_000, (time) => Math.floor(time / 60_000) * 60_000)
  const marks = useMemo(() => resolveRepoMarkAppearances(repos), [repos])
  const built = useMemo(
    () =>
      buildBloodRows({
        rows,
        marks,
        view,
        open,
        now,
        locale,
        look,
        t,
        measureName: (name) => measureName(name),
        reviews: { hostedReviewCache, prCache },
        pendingTitle: (creationId) => {
          const entry = creations[creationId]
          return entry
            ? pendingCreationTitle(entry, t)
            : t('auto.lib.pendingWorktreeCreation.creatingNewWorkspace', 'Creating new workspace')
        },
        wakes: ({ paneKey, saved }) => {
          const until = (records.get(paneKey) ?? saved)?.snoozedUntil
          return until === undefined ? '' : snoozeWakeLabel(until, now, t)
        }
      }),
    [rows, marks, view, open, now, locale, look, t, hostedReviewCache, prCache, creations, records]
  )
  const shown = useMemo(
    () => ({ ...built, feed: { ...built.feed, front: frontKey ?? '' } }),
    [built, frontKey]
  )
  const steppable = useMemo(
    () =>
      rows.flatMap((row) =>
        row.kind === 'thread' && !row.archived && !row.snoozed && !row.thread.saved
          ? [row.thread]
          : []
      ),
    [rows]
  )

  const flippedAt = useRef(-Infinity)
  const flipDone = (thread: SidebarThread, done: boolean): void => {
    const time = performance.now()
    // A second click could hit the next row after this one moves.
    if (time - flippedAt.current < 400) {
      return
    }
    flippedAt.current = time
    if (done) {
      actions.restore(thread.paneKey)
    } else if (!threadRuns(thread)) {
      actions.archive(thread.paneKey)
    }
  }
  const answer = ({ what, at }: BloodTold): void => {
    const thread = shown.threads[at]
    const header = shown.headers[at]
    switch (what) {
      case BLOOD_TOLD.open:
        if (thread) {
          return actions.open(thread)
        }
        return shown.places[at] ? openPlace(shown.places[at], list.repoOf) : undefined
      case BLOOD_TOLD.flipDone:
        return thread ? flipDone(thread, shown.feed.threads[at].done) : undefined
      case BLOOD_TOLD.fold:
        return header ? appStoreActions.toggleCollapsedGroup(header.key) : undefined
      case BLOOD_TOLD.foldDone:
        return appStoreActions.toggleCollapsedGroup(ARCHIVED_GROUP_KEY)
      case BLOOD_TOLD.foldAll:
        return collapse.toggle?.()
      case BLOOD_TOLD.more:
        return header
          ? toggleMore(header.key ? `${header.key}:more` : NO_PROJECT_MORE_KEY)
          : undefined
      case BLOOD_TOLD.toggleThreads:
        return appStoreActions.toggleCollapsedGroup(PROJECTS_SECTION_GROUP_KEY)
      case BLOOD_TOLD.search:
        return appStoreActions.openModal('worktree-palette')
      case BLOOD_TOLD.new:
        return openWorkspaceCreationComposerWithTourHandoff()
      case BLOOD_TOLD.bell:
        return appStoreActions.setSidebarBody('agents')
      case BLOOD_TOLD.settings:
        return appStoreActions.openSettingsPage()
      case BLOOD_TOLD.projectNew:
        if (header?.repo) {
          openHeaderCreateComposer(header.repo, { pinHost: header.pinHost === true })
        } else if (header?.projectGroup) {
          appStoreActions.openModal('new-workspace-composer', {
            initialProjectGroupId: header.projectGroup.id,
            telemetrySource: 'sidebar'
          })
        }
        return undefined
      default:
        return undefined
    }
  }
  const menuOf = ({ what, at }: BloodTold): BloodMenuSubject | null => {
    const thread = shown.threads[at]
    const header = shown.headers[at]
    switch (what) {
      case BLOOD_TOLD.rowMenu:
        return thread ? { kind: 'thread', thread, archived: shown.feed.threads[at].done } : null
      case BLOOD_TOLD.projectMenu:
        return header?.repo || header?.projectGroup ? { kind: 'project', header } : null
      case BLOOD_TOLD.filter:
        return { kind: 'view' }
      default:
        return null
    }
  }
  const { repoOf, namesHomeHosts } = list
  return {
    shown,
    steppable,
    frontKey,
    answer,
    menuOf,
    projects,
    cards: { rows, repoOf, namesHomeHosts }
  }
}
