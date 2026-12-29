import { useLayoutEffect, useMemo, useState } from 'react'
import { olderRowView } from '@/components/bots/sidebar/BotSidebarOlderChats'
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
import { botSidebarWorkerPagingLabel } from '#shared/bots/sidebar/bot-sidebar-tree'
import { attachedLineCard, useAttachedCardFamilies } from '../AttachedWorktreeCards'
import WorktreeCard from '../workspace-card/surface/WorktreeCard'
import { WORKTREE_CARD_SURFACE_MARGIN } from '../worktree-list/rows/indentation'
import type { LineMark } from './bot-art'
import type { BotFactsBook, LinePlace } from './bot-facts'
import { ChatLineFacts, LinkFacts, WorkerLineFacts } from './BotLineFacts'
import { useSaidList } from './use-said-list'

/** `gap-1` between a bot's lines, and `pt-1` over the first. */
const GAP = 4
/** `pb-2` under them. */
const UNDER = 8
/** `-ml-1` around workspace lines. */
const WORKER_LEFT = BOT_WORKSPACE_LINE_INDENT - GAP
const nothing = (): void => {}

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

/** A workspace with those under it, as AttachedWorktreeCards.tsx lays them out. */
function workerLines(
  book: BotFactsBook,
  under: string,
  families: readonly Family[],
  cardOf: CardOf
): { places: LinePlace[]; lines: React.JSX.Element[] } {
  const places: LinePlace[] = []
  const lines = families.flatMap((family) =>
    family.rows.map((row, at) => {
      const key = `${under} ${row.rowKey}`
      const { before, left, closing, after } = family.projection.frames[at]
      places.push({
        key,
        gap: (at === 0 ? GAP : 0) + before,
        left: WORKER_LEFT + left + WORKTREE_CARD_SURFACE_MARGIN,
        below: closing + after
      })
      const card = cardOf(family, at)
      return (
        <WorkerLineFacts
          key={key}
          book={book}
          id={key}
          card={card}
          row={() => <WorktreeCard {...card} />}
        />
      )
    })
  )
  return { places, lines }
}

function PagingFacts({
  book,
  id,
  view: { paging, steps },
  onStep
}: {
  book: BotFactsBook
  id: string
  view: ReturnType<typeof useBotSidebarChatFacts>['recent'][number]
  onStep: (steps: number) => void
}): React.JSX.Element {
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
  const [held, setHeld] = useState(true)
  useLayoutEffect(() => setHeld(false), [])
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
    () => [...recent.flatMap(({ open, lines }) => (open ? lines : [])), ...stray],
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
  const addWorkers = (count: number, under: string): void => {
    const own = attached.families.slice(family, family + count)
    family += count
    const all = workerLines(book, under, own, (one, at) =>
      attachedLineCard(one, at, attached, cards)
    )
    places.push(...all.places)
    said.push(...all.lines)
  }
  const addChat = (view: (typeof recent)[number], folded: boolean): void => {
    const { chat, open, steps } = view
    const key = `${id} ${chat.chatId}`
    const active = front?.entityId === chat.chatId
    const onStep = (next: number): void => paging.setChatSteps(chat.chatId, next)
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
            view={{ ...view, lines: [], paging: null, steps: 0 }}
            folded={folded}
            active={active}
            onOlderFocus={nothing}
            workerLines={chats.workerLines}
            others={others}
            lineageChildrenByParentIdentity={lineageChildrenByParentIdentity}
            onStep={onStep}
            onOpen={nothing}
          />
        )}
      />
    )
    if (!open) {
      return
    }
    addWorkers(view.lines.length, key)
    if (view.paging || steps > 0) {
      const indent = botWorkerPagingIndent(view.lines, { botSidebarView, repos })
      const at = { left: WORKER_LEFT + indent, below: GAP }
      if (view.paging) {
        places.push({ key: `${key} more`, gap: GAP, ...at })
      }
      if (steps > 0) {
        places.push({ key: `${key} fewer`, gap: GAP, ...at, beside: view.paging !== null })
      }
      said.push(
        <PagingFacts key={`${key} paging`} book={book} id={key} view={view} onStep={onStep} />
      )
    }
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
        look={{ height: 24, text: 22, size: 11, marks: [open ? OLDER_OPEN : OLDER_SHUT] }}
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
  endWidth: 14
}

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
