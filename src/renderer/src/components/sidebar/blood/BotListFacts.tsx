import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react'
import { olderRowView } from '@/components/bots/sidebar/BotSidebarOlderChats'
import { botChatShownLines } from '@/components/bots/sidebar/rows/BotChatWorkerLines'
import {
  BotSidebarChat,
  useBotSidebarChatFacts
} from '@/components/bots/sidebar/rows/BotSidebarChats'
import {
  BOT_WORKSPACE_LINE_INDENT,
  useBotSidebarListFacts,
  type useBotSidebarEntryFacts
} from '@/components/bots/sidebar/rows/BotSidebarEntry'
import { botWorkerPagingIndent } from '@/components/bots/work/BotWorkerPaging'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { Bot } from '#shared/bot-types'
import type { Worktree } from '#shared/worktree/types'
import { botChatFinishedFoldId } from '#shared/bots/chat-tree/bot-chat-tree'
import { botSidebarWorkerPagingLabel } from '#shared/bots/sidebar/bot-sidebar-tree'
import { attachedLineCard, useAttachedCardFamilies } from '../AttachedWorktreeCards'
import { WORKTREE_CARD_SURFACE_MARGIN } from '../worktree-list/rows/indentation'
import type { LineMark } from './bot-art'
import type { BotFactsBook, LinePlace, LineTree } from './bot-facts'
import { ChatLineFacts, FinishedRowFacts, LinkFacts, WorkerLineFacts } from './BotLineFacts'
import { useSaidList } from './use-said-list'

/** `gap-1` between a bot's lines, and `pt-1` over the first. */
export const GAP = 4
/** `pb-1.5` under them. */
export const UNDER = 6
/** `-ml-1` around workspace lines, and `ml-3.5` around those of a chat. */
const WORKER_LEFT = BOT_WORKSPACE_LINE_INDENT - GAP
const CHAT_WORKER_LEFT = BOT_WORKSPACE_LINE_INDENT + 14
/** StarterGuide in lineage-guides.tsx: under the middle of the chat's icon. */
export const STARTER_X = CHAT_WORKER_LEFT - GAP
export const STARTER_TO = STARTER_X + 12
const nothing = (): void => {}

/** The pointer or the focus is in Blood's list of bots, where nothing may move under it. */
export const BotListHeld = createContext(false)

type ListFacts = ReturnType<typeof useBotSidebarListFacts>
type ListProps = {
  book: BotFactsBook
  id: string
  bot: Bot
  list: ReturnType<typeof useBotSidebarEntryFacts>['list']
  onFold: () => void
  onFrontRowShown: (shown: boolean) => void
}

export function BotListFacts(props: ListProps): React.JSX.Element | null {
  const facts = useBotSidebarListFacts({ bot: props.bot, ...props.list })
  if (facts.loading) {
    return null
  }
  if (facts.hasChats) {
    return <BotChatsFacts {...props} facts={facts} />
  }
  return facts.shown && facts.shown.length > 0 ? (
    <BotWorkspacesFacts {...props} facts={facts} shown={facts.shown} />
  ) : null
}

type Family = ReturnType<typeof useAttachedCardFamilies>['families'][number]
type CardOf = (family: Family, index: number) => ReturnType<typeof attachedLineCard>

type Guides = Family['projection']['frames'][number]['guides']

/** LineageGuides and StarterGuide in lineage-guides.tsx; a line has at most one branch. */
function treePast(
  guides: Guides,
  edge: number,
  { leads, goesOn }: { leads: boolean; goesOn: boolean }
): LineTree | undefined {
  const rails = goesOn && !leads ? [STARTER_X] : []
  for (let rail = guides?.rails ?? null; rail; rail = rail.next) {
    rails.push(edge + rail.x)
  }
  const own = guides?.branch
  const branch = leads
    ? { x: STARTER_X, to: STARTER_TO, last: !goesOn }
    : own
      ? { x: edge + own.x, to: edge + own.to, last: own.last }
      : null
  return branch || rails.length > 0 ? { rails, branch } : undefined
}

/** A workspace with those under it, as AttachedWorktreeCards.tsx lays them out. */
function workerLines(
  book: BotFactsBook,
  under: string,
  families: readonly Family[],
  cardOf: CardOf,
  /** Of the chat above them; without one they only stand in the bot's list. */
  started?: ReadonlySet<Worktree>,
  /** The line past them leads to a row under them. */
  goesOn = false
): { places: LinePlace[]; lines: React.JSX.Element[] } {
  const places: LinePlace[] = []
  const edge = started ? CHAT_WORKER_LEFT : WORKER_LEFT
  const lastStarted = families.findLastIndex(({ rows }) => started?.has(rows[0].worktree))
  const lines = families.flatMap((family, place) =>
    family.rows.map((row, at) => {
      const key = `${under} ${row.rowKey}`
      const { before, left, closing, after, guides } = family.projection.frames[at]
      places.push({
        key,
        gap: (at === 0 ? GAP : 0) + before,
        left: edge + left + WORKTREE_CARD_SURFACE_MARGIN,
        below: closing + after,
        tree: treePast(guides, edge, {
          leads: at === 0 && started?.has(row.worktree) === true,
          goesOn: goesOn || place < lastStarted
        })
      })
      return <WorkerLineFacts key={key} {...cardOf(family, at)} book={book} id={key} />
    })
  )
  return { places, lines }
}

function PagingFacts({
  book,
  id,
  paging,
  steps,
  onStep
}: {
  book: BotFactsBook
  id: string
  onStep: (steps: number) => void
} & Pick<
  ReturnType<typeof useBotSidebarChatFacts>['recent'][number],
  'paging' | 'steps'
>): React.JSX.Element {
  const t = useTranslate()
  const label = paging && botSidebarWorkerPagingLabel(t, paging)
  const look = { height: 16, size: 11, text: 0 }
  return (
    <>
      {label ? (
        <LinkFacts
          book={book}
          id={`${id} more`}
          look={look}
          title={label}
          open={() => onStep(steps + 1)}
        />
      ) : null}
      {steps > 0 ? (
        <LinkFacts
          book={book}
          id={`${id} fewer`}
          look={look}
          title={t('bots.chats.showFewer', 'Show fewer')}
          open={() => onStep(0)}
        />
      ) : null}
    </>
  )
}

function BotChatsFacts({
  book,
  id,
  bot,
  list,
  facts: { chatTree, ownChats, paging },
  onFrontRowShown
}: ListProps & { facts: ListFacts }): React.JSX.Element {
  const t = useTranslate()
  // Settled before the first look at the clock, a chat would fold while it is being read.
  const [starting, setStarting] = useState(true)
  useLayoutEffect(() => setStarting(false), [])
  const held = useContext(BotListHeld) || starting
  const chats = useBotSidebarChatFacts({
    bot,
    tree: chatTree,
    ownChats,
    ...list,
    steps: paging.chatSteps,
    showOlder: paging.showOlderChats,
    held
  })
  const { recent, older, front, frontRowShown, others } = chats
  useLayoutEffect(() => {
    onFrontRowShown(frontRowShown)
    return () => onFrontRowShown(false)
  }, [frontRowShown, onFrontRowShown])
  const { stray } = chats.view
  const roots = useMemo(
    () => [...recent.flatMap((view) => (view.open ? botChatShownLines(view) : [])), ...stray],
    [recent, stray]
  )
  const { lineageChildrenByParentIdentity } = list
  const cards = {
    lineageChildrenByParentIdentity,
    lineOwnerHostId: bot.hostId,
    ...chats.workerLines
  }
  const attached = useAttachedCardFamilies({ roots, compactLine: true, ...cards })
  const botSidebarView = useAppStoreKey('botSidebarView')
  const repos = useAppStoreKey('repos')
  const places: LinePlace[] = []
  const said: React.JSX.Element[] = []
  let family = 0
  const addWorkers = (
    count: number,
    under: string,
    started?: ReadonlySet<Worktree>,
    goesOn = false
  ): void => {
    const own = attached.families.slice(family, family + count)
    family += count
    const card: CardOf = (one, at) => attachedLineCard(one, at, attached, cards)
    const all = workerLines(book, under, own, card, started, goesOn)
    places.push(...all.places)
    said.push(...all.lines)
  }
  const addChat = (view: (typeof recent)[number], folded: boolean): void => {
    const { chat, open, finished } = view
    const key = `${id} ${chat.chatId}`
    const active = front?.entityId === chat.chatId
    places.push({ key, gap: GAP, left: BOT_WORKSPACE_LINE_INDENT })
    said.push(
      <ChatLineFacts
        key={key}
        book={book}
        id={key}
        bot={bot}
        view={view}
        active={active}
        others={others}
        row={() => (
          <BotSidebarChat
            bot={bot}
            // Its row alone: Blood draws what stands under it.
            view={{ ...view, lines: [], paging: null, steps: 0, finished: null }}
            folded={folded}
            active={active}
            onOlderFocus={nothing}
            workerLines={chats.workerLines}
            others={others}
            started={chats.view.started}
            lineageChildrenByParentIdentity={lineageChildrenByParentIdentity}
            onStep={nothing}
            onOpen={nothing}
          />
        )}
      />
    )
    if (!open) {
      return
    }
    const { started } = chats.view
    const indent = botWorkerPagingIndent(finished ? [...view.lines, ...finished.all] : view.lines, {
      botSidebarView,
      repos
    })
    const addPaging = (
      stepsId: string,
      under: string,
      { paging: more, steps }: Pick<typeof view, 'paging' | 'steps'>,
      tree?: LineTree
    ): void => {
      if (!more && steps === 0) {
        return
      }
      const at = { gap: GAP, left: CHAT_WORKER_LEFT + indent, below: GAP, tree }
      if (more) {
        places.push({ key: `${under} more`, ...at })
      }
      if (steps > 0) {
        places.push({ key: `${under} fewer`, ...at, beside: more !== null })
      }
      said.push(
        <PagingFacts
          key={`${under} paging`}
          book={book}
          id={under}
          paging={more}
          steps={steps}
          onStep={(next) => paging.setChatSteps(stepsId, next)}
        />
      )
    }
    addWorkers(view.lines.length, key, started, finished !== null)
    addPaging(chat.chatId, key, view, finished ? { rails: [STARTER_X], branch: null } : undefined)
    if (!finished) {
      return
    }
    const under = `${key} finished`
    places.push({
      key: under,
      gap: GAP,
      left: CHAT_WORKER_LEFT + WORKTREE_CARD_SURFACE_MARGIN,
      tree: {
        rails: [],
        branch: {
          x: STARTER_X,
          // No icon stands before its text, so the line runs on to it.
          to: CHAT_WORKER_LEFT + indent - GAP,
          last: !finished.lines.some((line) => started.has(line))
        }
      }
    })
    said.push(
      <FinishedRowFacts
        key={under}
        book={book}
        id={under}
        text={indent - WORKTREE_CARD_SURFACE_MARGIN}
        bot={bot}
        chatId={chat.chatId}
        finished={finished}
      />
    )
    addWorkers(finished.lines.length, under, started)
    addPaging(botChatFinishedFoldId(chat.chatId), under, finished)
  }
  recent.forEach((view) => addChat(view, false))
  if (older.length > 0) {
    const open = paging.showOlderChats
    const key = `${id} older`
    places.push({ key, gap: GAP, left: BOT_WORKSPACE_LINE_INDENT })
    said.push(
      <LinkFacts
        key={key}
        book={book}
        id={key}
        look={{
          height: 24,
          text: 22,
          size: 11,
          marks: [open ? OLDER_OPEN : OLDER_SHUT],
          is: 'fold',
          open
        }}
        title={
          open
            ? t('bots.chats.hideOlder', 'Hide older')
            : t('bots.chats.older', 'Show {{count}} older', { count: older.length })
        }
        open={paging.toggleOlderChats}
      />
    )
    if (open) {
      older.forEach((view) => addChat(olderRowView(view), true))
    }
  }
  addWorkers(stray.length, id)
  useSaidList(book, id, { places, dimmed: bot.paused, under: places.length > 0 ? UNDER : 0 })
  return <>{said}</>
}

const icon = (name: string, size: number): LineMark => ({
  kind: 'icon',
  icon: name,
  x: 4,
  size,
  ink: 'var(--muted-foreground)'
})
const OLDER_SHUT = icon('right', 12)
const OLDER_OPEN = icon('down', 12)
/** The heading over a bot's workspaces, BotSidebarEntry.tsx. */
const HEADING = {
  height: 19,
  text: 18,
  size: 11,
  marks: [icon('branch', 10)],
  endMarks: [icon('down', 10)],
  endWidth: 14,
  is: 'fold',
  open: true
} satisfies Partial<React.ComponentProps<typeof LinkFacts>['look']>

/** A bot without chats: its workspaces under a heading that folds it. */
function BotWorkspacesFacts({
  book,
  id,
  bot,
  list,
  facts: { capped, paging },
  shown,
  onFold
}: ListProps & {
  facts: ListFacts
  shown: NonNullable<ListFacts['shown']>
}): React.JSX.Element {
  const t = useTranslate()
  const { workspaces, lineageChildrenByParentIdentity } = list
  const cards = { lineageChildrenByParentIdentity, lineOwnerHostId: bot.hostId }
  const attached = useAttachedCardFamilies({ roots: shown, compactLine: true, ...cards })
  const { places, lines } = workerLines(book, id, attached.families, (one, at) =>
    attachedLineCard(one, at, attached, cards)
  )
  const heading = `${id} heading`
  const more = `${id} more`
  const hidden = capped?.hiddenCount ?? 0
  useSaidList(book, id, {
    places: [
      { key: heading, gap: GAP, left: BOT_WORKSPACE_LINE_INDENT },
      ...places,
      ...(hidden > 0 ? [{ key: more, gap: GAP, left: BOT_WORKSPACE_LINE_INDENT }] : [])
    ],
    dimmed: bot.paused,
    under: UNDER
  })
  return (
    <>
      <LinkFacts
        book={book}
        id={heading}
        look={HEADING}
        title={t('bots.workspaces.heading', 'Workspaces · {{total}}', { total: workspaces.length })}
        open={onFold}
      />
      {lines}
      {hidden > 0 ? (
        <LinkFacts
          book={book}
          id={more}
          look={{ height: 24, text: 12, size: 12 }}
          title={
            paging.showAllWorkspaces
              ? t('bots.workspaces.showFewer', 'Show fewer')
              : t('bots.workspaces.showMore', 'Show {{count}} more', { count: hidden })
          }
          open={paging.toggleWorkspaces}
        />
      ) : null}
    </>
  )
}
