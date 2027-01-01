import { memo, useContext } from 'react'
import { openBehind, useMoreLabel } from '@/components/bots/sidebar/main-bots/BotsUnderMain'
import {
  useBehindBotLine,
  useBehindGroupLine,
  type BehindEntry,
  type BehindLine,
  type BehindLineOf
} from '@/components/bots/sidebar/main-bots/use-behind-line'
import { useBehindOrder } from '@/components/bots/sidebar/main-bots/use-behind-order'
import type { RowsBehind } from '@/components/bots/sidebar/main-bots/use-main-bots'
import { BOT_WORKSPACE_LINE_INDENT } from '@/components/bots/sidebar/rows/BotSidebarEntry'
import { useBotArt, type LineMark } from './bot-art'
import type { BotFactsBook, LinePlace } from './bot-facts'
import { behindListKey } from './bot-facts-feed'
import { BotListHeld, GAP, STARTER_TO, STARTER_X, UNDER } from './BotListFacts'
import { endOfBot, foldMarkOf, LinkFacts, PLAIN_LINE, useSaidLine } from './BotLineFacts'
import { useSaidList } from './use-said-list'

/** As far in as a worker under a chat, its picture a little over the border. */
const LEFT = STARTER_TO - GAP
const PICTURE = { x: 9, size: 16 }
const TEXT = PICTURE.x + PICTURE.size + 6

type Said = { book: BotFactsBook; id: string }
type Props = Said & { behind: RowsBehind }

/** The bots behind a main row: one line each under it while it is open. */
export function BehindFacts({
  isBot = false,
  ...props
}: Props & {
  /** Its own arrow is for its chats, so a line under those opens the bots. */
  isBot?: boolean
}): React.JSX.Element | null {
  const { fold } = props.behind
  return fold && (isBot || fold.open) ? <BehindLines {...props} isBot={isBot} fold={fold} /> : null
}

function BehindLines({
  book,
  id,
  behind,
  isBot,
  fold
}: Props & { isBot: boolean; fold: NonNullable<RowsBehind['fold']> }): React.JSX.Element {
  const list = behindListKey(id)
  const more = `${list} more`
  const title = useMoreLabel(behind)
  const ordered = useBehindOrder(id, behind, useContext(BotListHeld))
  const entries = fold.open ? ordered : []
  const places: LinePlace[] = [
    ...(isBot ? [{ key: more, gap: GAP, left: BOT_WORKSPACE_LINE_INDENT }] : []),
    ...entries.map((entry, at) => ({
      key: `${list} ${entry.id}`,
      gap: GAP,
      left: LEFT,
      tree: {
        rails: [],
        branch: { x: STARTER_X, to: STARTER_TO, last: at === entries.length - 1 }
      }
    }))
  ]
  useSaidList(book, list, { places, dimmed: false, under: UNDER })
  return (
    <>
      {isBot ? (
        <LinkFacts
          book={book}
          id={more}
          look={{
            link: false,
            height: 24,
            text: 22,
            size: 12,
            ...foldMarkOf(fold.open),
            is: 'fold',
            open: fold.open
          }}
          title={title}
          open={fold.onToggle}
        />
      ) : null}
      {entries.map((entry) => {
        const line = {
          book,
          id: `${list} ${entry.id}`,
          count: behind.counts.get(entry.id) ?? 0,
          state: behind.states.get(entry.id),
          isActive: behind.front.has(entry.id)
        }
        return entry.kind === 'bot' ? (
          <BotLine key={entry.id} {...line} entry={entry} />
        ) : (
          <GroupLine key={entry.id} {...line} entry={entry} />
        )
      })}
    </>
  )
}

const BotLine = memo(function BotLine({
  book,
  id,
  ...line
}: Said & BehindLineOf<Extract<BehindEntry, { kind: 'bot' }>>): null {
  const art = useBotArt(line.entry.bot)
  useSaidBehind(book, id, line.entry, useBehindBotLine(line), { kind: 'face', ...PICTURE, art })
  return null
})

const GroupLine = memo(function GroupLine({
  book,
  id,
  ...line
}: Said & BehindLineOf<Extract<BehindEntry, { kind: 'group' }>>): null {
  useSaidBehind(book, id, line.entry, useBehindGroupLine(line), {
    kind: 'icon',
    icon: 'group',
    x: PICTURE.x + 2,
    size: 12,
    ink: 'var(--muted-foreground)'
  })
  return null
})

function useSaidBehind(
  book: BotFactsBook,
  id: string,
  entry: BehindEntry,
  { name, value, needs, sign, words, unread, active, dimmed }: BehindLine,
  picture: LineMark
): void {
  useSaidLine(
    book,
    id,
    {
      ...PLAIN_LINE,
      text: TEXT,
      title: name,
      value,
      needs,
      state: words,
      marks: [picture],
      ...endOfBot(sign),
      active,
      bold: unread || active,
      // Dimmed, its piece of the tree line would be as well.
      quiet: dimmed && !active
    },
    { open: () => openBehind(entry), entryId: entry.id, hasCard: true }
  )
}
