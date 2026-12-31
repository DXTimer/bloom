import { createContext, useContext, useMemo } from 'react'
import { appStoreActions } from '@/store/actions'
import { useShallow } from '@/store/shallow'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import { selectActiveBotGroupRoomId } from '@/lib/bot-group-catalog'
import { SEAM_FRONT_TAB_FIELDS } from '@/lib/bot-group-tab-picks'
import { botRefKey } from '@/lib/bot-hosts'
import { isSecondaryAppWindow } from '@/lib/workspace/ownership/window-ownership-client'
import {
  isSharedBotHost,
  useSharedBotHosts
} from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import { botGroupSessionIds, findBotGroupRoom, type BotGroup } from '#shared/bots/groups/bot-group'
import {
  botStatusNeedsAttention,
  type BotPreviewFacts
} from '#shared/bots/sidebar/bot-collapsed-preview'
import {
  mainBotEntryHost,
  mainBotsByHost,
  mainBotStatus,
  putBehindMain,
  withBehindMain
} from '#shared/bots/sidebar/bot-sidebar-main-bots'
import type { BotRowLine } from '#shared/bots/sidebar/bot-row-line'
import { folderWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import type { WorktreeStatus } from '#shared/worktree/row-display/worktree-status-rollup'
import { useAttentionByRow, type BotAskPanes } from '../../folders/bot-folder-attention'
import { useRoomStatuses } from '../ordering/use-bot-sidebar-arrangement'
import type { BotSidebarSelectionEntry as Entry } from '../ordering/use-bot-sidebar-selection'

/** What a row behind the main one does; a failure of a bot's worker is that bot's own news. */
export type BehindState = WorktreeStatus | 'worker-failed'

export type MainBots = {
  /** The rows behind each main one, by its key. */
  behind: ReadonlyMap<string, readonly Entry[]>
  /** By the key of a row behind; a quiet one is left out. */
  states: ReadonlyMap<string, BehindState>
  permissions: BotAskPanes
  /** Their rooms count the questions asked there. */
  groups: readonly BotGroup[]
  /** The main ones that are a bot, by their keys. */
  mainBots: ReadonlyMap<string, Entry>
}

const NOTHING_BEHIND: MainBots['behind'] = new Map()
const NO_STATES: MainBots['states'] = new Map()
const NO_ENTRIES: readonly Entry[] = []
const NO_ASKS: BotAskPanes = new Map()
const NO_ROOMS: readonly BotGroup[] = []
const NO_GROUPS: readonly Extract<Entry, { kind: 'group' }>[] = []

/** Set by the provider of the Bots section, for the rows and folders in it. */
export const MainBotsContext = createContext<MainBots | null>(null)

/** Puts the bots of a server behind its main one, as Bot options say; another window lists what it holds. */
export function useBehindMain(
  saved: readonly Entry[],
  listed: readonly Entry[],
  /** Rows that stay in the list, such as the open one and pinned ones. */
  kept: readonly string[],
  enabled: boolean
): ReturnType<typeof putBehindMain<Entry>> {
  const choices = useAppStoreKey('botSidebarView', (view) => view.mainBots)
  const shared = useSharedBotHosts()
  const roomId = useAppStoreFields(SEAM_FRONT_TAB_FIELDS, selectActiveBotGroupRoomId)
  const applies = enabled && !isSecondaryAppWindow()
  const stays = useShallow((ids: ReadonlySet<string>) => ids)(new Set(kept))
  return useMemo(() => {
    if (!applies) {
      return { shown: listed, behind: NOTHING_BEHIND }
    }
    const room =
      roomId &&
      saved.find((entry) => entry.kind === 'group' && findBotGroupRoom([entry.group], roomId))
    const mains = mainBotsByHost(
      saved,
      choices,
      (hostId) => shared.length > 0 && isSharedBotHost(hostId)
    )
    return putBehindMain(listed, mains, room ? new Set([...stays, room.id]) : stays)
  }, [applies, saved, listed, choices, shared, roomId, stays])
}

/** What the rows behind a main one say, for that main one. */
export function useMainBots(
  { behind }: Pick<MainBots, 'behind'>,
  saved: readonly Entry[],
  factOf: ReadonlyMap<string, Pick<BotPreviewFacts, 'status'> & { hostDown: unknown }>,
  /** Bots with a worker that failed. */
  workerFailed: ReadonlySet<string>,
  permissions: BotAskPanes
): MainBots {
  const hidden = useMemo(() => [...behind.values()].flat(), [behind])
  const groups = useMemo(
    () =>
      hidden.length > 0
        ? hidden.flatMap((entry) => (entry.kind === 'group' ? [entry] : []))
        : NO_GROUPS,
    [hidden]
  )
  const rooms = useRoomStatuses(groups)
  const found = new Map<string, BehindState>(rooms)
  for (const { id } of hidden) {
    const fact = factOf.get(id)
    if (!fact || fact.hostDown) {
      continue
    }
    const { status } = fact
    if (botStatusNeedsAttention(status)) {
      found.set(id, status)
    } else if (workerFailed.has(id)) {
      found.set(id, 'worker-failed')
    } else if (status === 'working' || status === 'monitoring') {
      found.set(id, status)
    }
  }
  const states = useShallow((all: MainBots['states']) => all)(found)
  // A member's question in a group's room waits once, in that room.
  const inRooms = useMemo(
    () =>
      hidden.length > 0
        ? new Set(
            saved.flatMap((entry) =>
              entry.kind === 'group'
                ? botGroupSessionIds([entry.group, ...(entry.group.threads ?? [])]).map(chatPaneKey)
                : []
            )
          )
        : null,
    [hidden, saved]
  )
  const asks = useMemo(() => {
    if (!inRooms?.size) {
      return permissions
    }
    const all = new Map(permissions)
    for (const entry of hidden) {
      const key = entry.kind === 'bot' ? botRefKey(entry.bot) : null
      const panes = key && all.get(key)
      if (key && panes) {
        all.set(
          key,
          panes.filter((pane) => pane === null || !inRooms.has(pane))
        )
      }
    }
    return all
  }, [permissions, hidden, inRooms])
  const allGroups = useMemo(
    () => saved.flatMap((entry) => (entry.kind === 'group' ? [entry.group] : [])),
    [saved]
  )
  const mainBots = useMemo(
    () =>
      new Map(
        saved.flatMap((entry) =>
          entry.kind === 'bot' && behind.has(entry.id) ? [[entry.id, entry] as const] : []
        )
      ),
    [saved, behind]
  )
  return useMemo(
    () => ({ behind, states, permissions: asks, groups: allGroups, mainBots }),
    [behind, states, asks, allGroups, mainBots]
  )
}

/** Adds the rows behind the main ones among these, so a folder or Pinned counts them too. */
export function useWithBehindMain(): (entries: readonly Entry[]) => readonly Entry[] {
  const behind = useContext(MainBotsContext)?.behind ?? NOTHING_BEHIND
  return (entries) => withBehindMain(entries, behind)
}

/** What a row says for those behind it: nothing for a row that is not the main one of a server. */
export function useRowsBehind(mainId: string) {
  const t = useTranslate()
  const all = useContext(MainBotsContext)
  const entries = all?.behind.get(mainId) ?? NO_ENTRIES
  const main = all?.mainBots.get(mainId)
  const counted = useMemo(() => (main ? [main, ...entries] : entries), [main, entries])
  const counts = useAttentionByRow(counted, all?.permissions ?? NO_ASKS, all?.groups ?? NO_ROOMS)
  const asking = entries.filter(({ id }) => counts.has(id))
  const [first, ...more] = asking.map((entry) =>
    entry.kind === 'bot' ? entry.bot.name : entry.group.name
  )
  const unread = entries.filter(({ home }) => home.isUnread)
  const states = entries.flatMap(({ id }) => {
    const state = all?.states.get(id)
    return state ? [state === 'worker-failed' ? 'failed' : state] : []
  })
  return {
    entries,
    counts,
    states: all?.states ?? NO_STATES,
    needsYou: entries.reduce((sum, { id }) => sum + (counts.get(id) ?? 0), 0),
    /** What waits in a main bot itself, without what its group counts; null for any other row. */
    own: main ? (counts.get(mainId) ?? 0) : null,
    /** Null while none of them has something new. */
    markRead:
      unread.length > 0
        ? () => {
            for (const entry of unread) {
              appStoreActions.setWorkspaceUnreadByUser(
                folderWorkspaceKey(entry.home.id),
                false,
                mainBotEntryHost(entry)
              )
            }
          }
        : null,
    statusWith: <S extends WorktreeStatus | null>(own: S) => mainBotStatus(own, states),
    /** Who waits, in words for the main row's second line. */
    asks: !first
      ? null
      : more.length > 0
        ? t('bots.main.manyNeedYou', '{{name}} and {{count}} more need you', {
            name: first,
            count: more.length
          })
        : t('bots.main.needsYou', '{{name}} needs you', { name: first })
  }
}
export type RowsBehind = ReturnType<typeof useRowsBehind>

/** The main row's second line: who waits behind it, else its own. */
export function behindLine<L extends BotRowLine | null>(
  { asks }: Pick<RowsBehind, 'asks'>,
  own: L
): L | BotRowLine {
  return asks ? { kind: 'activity', place: null, text: asks, at: null } : own
}
