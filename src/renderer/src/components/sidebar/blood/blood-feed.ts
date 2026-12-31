import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import type { Translate } from '@/i18n/use-translate'
import { monogramFontScale } from '#shared/repository/appearance/repo-monogram'
import { softMarkColors } from '#shared/repository/appearance/repo-badge-color'
import {
  repoMarkKey,
  type resolveRepoMarkAppearances
} from '#shared/repository/appearance/repo-mark-appearance'
import { finishedFilterTitle } from '@/components/bots/sidebar/finished-filter-labels'
import type { BloodColors, BloodLook } from './blood-look'
import { resolveBloodReviewId, type ReviewCaches } from './blood-review'
import type { UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import type { SidebarThread } from '../threads/thread-record'
import { threadRowTitle } from '../threads/unified/thread-list-title'
import { threadMark, type ThreadMark } from '../threads/unified/thread-mark'
import {
  ARCHIVED_GROUP_KEY,
  isSectionKey,
  type ThreadListHeader,
  type ThreadListRow
} from '../threads/unified/unified-thread-rows'

export type FeedMark = 'working' | 'needsYou' | 'failed' | 'done' | ''
type FeedThread = {
  id: string
  title: string
  project: number
  workspace: string
  agent: string
  mark: FeedMark
  /** Also while it works or needs you. */
  unread: boolean
  time: string
  closed: boolean
  done: boolean
  /** Painter's number for a pull-request mark; 0 is none. */
  review: number
}
type FeedProject = {
  name: string
  letters: string
  fill: number
  ink: number
  letterPt: number
  repo: boolean
  nameWidth: number
  menu: boolean
  create: boolean
  menuLabel: string
  createLabel: string
}
type FeedRow =
  | { kind: 'gap' }
  | { kind: 'heading'; at: number; folded: boolean; mark: FeedMark }
  | { kind: 'done'; folded: boolean; count: number }
  | { kind: 'thread'; at: number }
  | { kind: 'more'; at: number; open: boolean }

/** A row's arrow; no name means it has none. */
export type FeedFold = { foldName: string; open: boolean }
/** For who does not see it: a line that folds what is under it, or one that is only text. */
export type LineIs = '' | 'fold' | 'text'
/** A chat, a worker's workspace or a link under a bot, measured from the bot's top left. */
export type FeedBotLine = FeedFold & {
  /** Its number among all bots' lines. */
  at: number
  top: number
  height: number
  left: number
  text: number
  /** Only for a link. */
  titleWidth: number
  title: string
  /** How wide its title is, for the arrow after it. */
  nameWidth: number
  value: string
  /** A time that says something new. */
  loud: boolean
  needs: string
  /** Its signs in words, for who does not see them. */
  state: string
  /** The picture of the tree lines past it, from the end of the line before it to its own; 0 is none. */
  tree: number
  treeLeft: number
  treeWidth: number
  /** The painter's numbers for what stands before the title and at the end; 0 is nothing. */
  picture: number
  end: number
  endWidth: number
  ringX: number
  ringY: number
  ring: number
  working: boolean
  active: boolean
  bold: boolean
  quiet: boolean
  dimmed: boolean
  size: number
  is: LineIs
}
type FeedBot = FeedFold & {
  /** A folder, or the heading over pinned rows. */
  kind: 'bot' | 'folder' | 'pins'
  /** Room above it, part of its height. */
  above: number
  /** The room under its box, part of its height; a folder and a heading have no box. */
  under: number
  indent: number
  /** The name of a folder's options button. */
  menuName: string
  /** With its lines. */
  height: number
  lines: FeedBotLine[]
  name: string
  /** How wide its name is, for the arrow after it. */
  nameWidth: number
  line: string
  age: string
  needs: string
  /** The painter's number for its picture; its folded face is the next one. */
  picture: number
  working: boolean
  faceWorking: boolean
  active: boolean
  unread: boolean
  dimmed: boolean
}
export type FeedBots = {
  shown: boolean
  open: boolean
  first: boolean
  /** The search button, the field under the header, or results in the list's place. */
  find: 'never' | 'shut' | 'field' | 'results'
  /** The picture of the filter button while it leaves workers out; 0 is the plain button. */
  filter: number
  items: FeedBot[]
  /** The folded header's faces, as places in `items`. */
  faces: { at: number }[]
}
export const NO_FEED_BOTS: FeedBots = {
  shown: false,
  open: false,
  first: false,
  find: 'never',
  filter: 0,
  items: [],
  faces: []
}

/** Recent sessions; without items the section is not there. */
export type FeedSessions = {
  open: boolean
  items: { title: string; time: string; mark: FeedMark; active: boolean }[]
}

/** What web/surface.blood reads. */
export type BloodFeed = {
  threads: FeedThread[]
  projects: FeedProject[]
  rows: FeedRow[]
  words: Record<
    | 'search'
    | 'threads'
    | 'done'
    | 'more'
    | 'fewer'
    | 'needsYou'
    | 'failed'
    | 'compose'
    | 'options'
    | 'bell'
    | 'foldAll'
    | 'markDone'
    | 'markUndone'
    | 'settings'
    | 'bots'
    | 'newBot'
    | 'newBotMenu'
    | 'findBot'
    | 'finishedFilter'
    | 'sessions',
    string
  >
  /** How wide the titles of the sections are. */
  titles: Record<'bots' | 'sessions' | 'threads', number>
  bots: FeedBots
  sessions: FeedSessions
  /** How many things need the owner, beside the bell; none is empty. */
  attention: string
  look: BloodColors
  detailed: boolean
  open: boolean
  front: string
}

/** A feed, and what its numbers stand for when a click comes back. */
export type BloodPlace = Extract<ThreadListRow, { kind: 'workspace' | 'pending' }>
export type BloodRows = {
  feed: BloodFeed
  threads: readonly (SidebarThread | null)[]
  /** What a row without a thread opens: a workspace, or one that is being made. */
  places: readonly (BloodPlace | null)[]
  headers: readonly ThreadListHeader[]
  reviewIds: readonly number[]
}
/** Without the thread in front, which changes at every click. */
type BuiltRows = Omit<BloodRows, 'feed'> & { feed: Omit<BloodFeed, 'front'> }

/** A stopped, silent or unconfirmed turn has no mark of its own in Blood yet. */
const MARKS: Partial<Record<ThreadMark, FeedMark>> = {
  working: 'working',
  monitoring: 'working',
  waiting: 'needsYou',
  blocked: 'needsYou',
  permission: 'needsYou',
  failed: 'failed',
  limited: 'failed',
  done: 'done'
}
export const feedMark = (mark: ThreadMark | undefined): FeedMark => (mark && MARKS[mark]) || ''

const NO_PROJECT: FeedProject = {
  name: '',
  letters: '',
  fill: 0,
  ink: 0,
  letterPt: 9,
  repo: false,
  nameWidth: 0,
  menu: false,
  create: false,
  menuLabel: '',
  createLabel: ''
}
const hex = (color: string): number => Number.parseInt(color.replace('#', '').slice(0, 6), 16) || 0

/** The colour of a badge's wash; Blood lays it on at the same 20%. */
const washOf = (rgba: string): number =>
  (rgba.match(/\d+/g) ?? []).slice(0, 3).reduce((all, part) => all * 256 + Number(part), 0)

export function buildBloodRows(args: {
  rows: readonly ThreadListRow[]
  marks: ReturnType<typeof resolveRepoMarkAppearances>
  view: UnifiedSidebarView
  open: boolean
  now: number
  locale: string
  look: BloodLook
  t: Translate
  measureName: (name: string) => number
  reviews: ReviewCaches
  /** What a workspace that is being made is called. */
  pendingTitle: (creationId: string) => string
  /** Until when a thread is snoozed, in words. */
  wakes: (thread: SidebarThread) => string
}): BuiltRows {
  const { rows, marks, view, now, locale, t } = args
  const threads: (SidebarThread | null)[] = []
  const places: (BloodPlace | null)[] = []
  const headers: ThreadListHeader[] = []
  const reviewIds = new Set<number>()
  const feed: BuiltRows['feed'] = {
    threads: [],
    // Threads above any heading belong to the first.
    projects: [NO_PROJECT],
    rows: [],
    words: {
      search: t('auto.components.sidebar.SidebarNav.80611a8b10', 'Search'),
      threads: t('threads.title', 'Threads'),
      done: t('threads.done', 'Done'),
      more: t('threads.showMore', 'Show more'),
      fewer: t('threads.fewer', 'Show fewer'),
      needsYou: t('sidebar.cardSlot.needsYou', 'Needs you'),
      failed: t('sidebar.cardSlot.failed', 'Failed'),
      compose: t('auto.components.sidebar.SidebarHeader.92154beb7e', 'New workspace'),
      options: t('threads.options', 'Thread options'),
      bell: t('dashboard.sidebar.openActivity', 'View activity'),
      foldAll: t(
        'auto.components.sidebar.SidebarHeader.collapseAllProjects',
        'Collapse all projects'
      ),
      markDone: t('threads.markDone', 'Mark as done'),
      markUndone: t('threads.markNotDone', 'Mark as not done'),
      settings: t('auto.components.sidebar.SidebarToolbar.settings', 'Settings'),
      bots: t('bots.section.title', 'Bots'),
      newBot: t('bots.section.newBot', 'New bot'),
      newBotMenu: t('bots.folders.createMenu', 'New bot, group chat or folder'),
      findBot: t('bots.search.open', 'Search bots'),
      finishedFilter: finishedFilterTitle(t),
      sessions: t('studio.sessions', 'Recent sessions')
    },
    titles: { bots: 0, sessions: 0, threads: 0 },
    bots: NO_FEED_BOTS,
    sessions: { open: true, items: [] },
    attention: '',
    look: args.look.colors,
    detailed: view.threadRows === 'detailed',
    open: args.open
  }
  const addThread = (
    row: Omit<FeedThread, 'project'>,
    thread: SidebarThread | null,
    place: BloodPlace | null = null
  ): void => {
    feed.rows.push({ kind: 'thread', at: feed.threads.length })
    feed.threads.push({ ...row, project: feed.projects.length - 1 })
    threads.push(thread)
    places.push(place)
  }
  headers.push({ kind: 'header', key: '', label: '', depth: 0, folded: false })
  for (const row of rows) {
    if (row.kind === 'gap') {
      feed.rows.push({ kind: 'gap' })
    } else if (row.kind === 'more') {
      feed.rows.push({ kind: 'more', at: feed.projects.length - 1, open: row.open })
    } else if (row.kind === 'workspace' || row.kind === 'pending') {
      const title =
        row.kind === 'pending'
          ? args.pendingTitle(row.creationId)
          : row.worktree.displayName?.trim() || row.worktree.branch
      addThread(
        {
          id: row.key,
          title,
          workspace: '',
          agent: '',
          mark: row.kind === 'pending' ? 'working' : '',
          unread: false,
          time: '',
          closed: false,
          done: false,
          review: 0
        },
        null,
        row
      )
    } else if (row.kind === 'thread') {
      const { thread } = row
      const workspace = thread.worktree.displayName?.trim() || thread.worktree.branch
      const review = view.reviews ? resolveBloodReviewId(thread, args.reviews, args.look, t) : 0
      if (review > 0) {
        reviewIds.add(review)
      }
      addThread(
        {
          id: row.key,
          title: threadRowTitle(thread, workspace, t),
          workspace,
          agent: thread.plainTerminal ? '' : thread.agentType,
          mark: row.archived || row.snoozed ? '' : feedMark(threadMark(thread)),
          unread: !row.snoozed && thread.unread === true,
          time: row.snoozed
            ? args.wakes(thread)
            : view.timestamp
              ? formatUiShortTimeAgo(thread.latestTimestamp, locale, now)
              : '',
          closed: thread.saved !== undefined,
          done: row.archived,
          review
        },
        thread
      )
    } else if (row.key === ARCHIVED_GROUP_KEY) {
      feed.rows.push({ kind: 'done', folded: row.folded, count: row.count ?? 0 })
    } else {
      // Snoozed stands apart from the projects above it, as Done does.
      if (isSectionKey(row.key)) {
        feed.rows.push({ kind: 'gap' })
      }
      const look = row.repo && marks.get(repoMarkKey(row.repo))
      const soft = look && softMarkColors(look.color, args.look.dark ? 'dark' : 'light')
      const letters = look?.icon.type === 'letters' ? look.icon.text : ''
      feed.rows.push({
        kind: 'heading',
        at: feed.projects.length,
        folded: row.folded,
        mark: feedMark(row.mark)
      })
      feed.projects.push({
        name: row.label,
        letters,
        fill: washOf(soft?.background ?? ''),
        ink: hex(soft?.foreground ?? ''),
        letterPt: letters ? monogramFontScale(letters) * 16 : 9,
        repo: letters !== '',
        nameWidth: args.measureName(row.label),
        menu: Boolean(row.repo ?? row.projectGroup),
        create: Boolean(row.repo ?? row.projectGroup?.parentPath),
        menuLabel: row.repo
          ? t('auto.components.sidebar.WorktreeList.609633a9e6', 'Project actions for {{value0}}', {
              value0: row.label
            })
          : t('auto.components.sidebar.WorktreeList.79465e9034', 'Group actions for {{value0}}', {
              value0: row.label
            }),
        createLabel: t(
          'auto.components.sidebar.WorktreeList.bb85cd86ba',
          'Create workspace for {{value0}}',
          { value0: row.label }
        )
      })
      headers.push(row)
    }
  }
  feed.rows.push({ kind: 'gap' })
  return { feed, threads, places, headers, reviewIds: [...reviewIds] }
}
