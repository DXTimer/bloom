import { createContext, useContext, useMemo } from 'react'
import { appStoreActions } from '@/store/actions'
import { useShallow } from '@/store/shallow'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import { selectActiveBotGroupRoomId } from '@/lib/bot-group-catalog'
import { SEAM_FRONT_TAB_FIELDS } from '@/lib/bot-group-tab-picks'
import { readLiveBotHostIds, subscribeToBotChanges } from '@/lib/bot-catalog-snapshot'
import { botRefKey } from '@/lib/bot-hosts'
import { useAppViewExternalStore } from '@/store/retained-views/app-state-view'
import { isSecondaryAppWindow } from '@/lib/workspace/ownership/window-ownership-client'
import {
  isSharedBotHost,
  useSharedBotHosts
} from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { BOTS_GROUP_KEY, getLineageGroupKey } from '#shared/sidebar-list/sections/group-keys'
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
  serversByHost,
  withBehindMain,
  type ServerRows
} from '#shared/bots/sidebar/bot-sidebar-main-bots'
import type { ExecutionHostId } from '#shared/execution-host/execution-host'
import type { BotRowLine } from '#shared/bots/sidebar/bot-row-line'
import { folderWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import type { WorktreeStatus } from '#shared/worktree/row-display/worktree-status-rollup'
import { useAttentionByRow, type BotAskPanes } from '../../folders/bot-folder-attention'
import { useRoomStatuses } from '../ordering/use-bot-sidebar-arrangement'
import type { BotSidebarSelectionEntry as Entry } from '../ordering/use-bot-sidebar-selection'
import { toggleMainBot } from './main-bot-choice'

/** What a row behind the main one does; a failure of a bot's worker is that bot's own news. */
export type BehindState = WorktreeStatus | 'worker-failed'

export type MainBots = {
  /** The rows behind each main one, by its key. */
  behind: ReadonlyMap<string, readonly Entry[]>
  /** What each row does, by its key; a quiet one is left out. */
  states: ReadonlyMap<string, BehindState>
  permissions: BotAskPanes
  /** Their rooms count the questions asked there. */
  groups: readonly BotGroup[]
  /** The main ones that are a bot, by their keys. */
  mainBots: ReadonlyMap<string, Entry>
  /** Whether those behind it stand under it, by its key; one that cannot open now is left out. */
  folds: ReadonlyMap<string, boolean>
  /** The bots and the group that are open, by their keys. */
  front: ReadonlySet<string>
  /** The servers whose rows can stand under one. */
  servers: ReadonlyMap<ExecutionHostId, ServerRows<Entry>>
  /** Every row by its key, listed or not. */
  saved: ReadonlyMap<string, Entry>
  /** Those the filters leave in the list, also behind a main one. */
  listed: ReadonlySet<string>
}
type Behind = ReturnType<typeof putBehindMain<Entry>> &
  Pick<MainBots, 'folds' | 'front' | 'servers' | 'listed'>

const NOTHING_BEHIND: MainBots['behind'] = new Map()
const NO_FOLDS: MainBots['folds'] = new Map()
const NO_FRONT: MainBots['front'] = new Set()
const NO_STATES: MainBots['states'] = new Map()
const NO_ENTRIES: readonly Entry[] = []
const NO_ASKS: BotAskPanes = new Map()
const NO_ROOMS: readonly BotGroup[] = []
const NO_SERVERS: MainBots['servers'] = new Map()
/** For a row outside the Bots section. */
export const NO_MAIN_BOTS: MainBots = {
  behind: NOTHING_BEHIND,
  states: NO_STATES,
  permissions: NO_ASKS,
  groups: NO_ROOMS,
  mainBots: new Map(),
  folds: NO_FOLDS,
  front: NO_FRONT,
  servers: NO_SERVERS,
  saved: new Map(),
  listed: new Set()
}

/** Set by the provider of the Bots section, for the rows and folders in it. */
export const MainBotsContext = createContext<MainBots | null>(null)

/** Puts the bots of a server behind its main one, as Bot options say; another window lists what it holds. */
export function useBehindMain(
  saved: readonly Entry[],
  listed: readonly Entry[],
  /** Rows that stay in the list, such as pinned ones. */
  kept: readonly string[],
  /** The open bots, which stay in it too, unless they stand under their main row. */
  openIds: readonly string[],
  /** The one a search result shows, which stays as an open one does. */
  foundId: string | undefined,
  poppedOut: ReadonlySet<string>,
  /** The rows in a folded folder or Pinned. */
  outOfSight: ReadonlySet<string>,
  enabled: boolean
): Behind {
  const choices = useAppStoreKey('botSidebarView', (view) => view.mainBots)
  const openHosts = useAppStoreKey('botSidebarView', (view) => view.openMainBots)
  const collapsed = useAppStoreKey('collapsedGroups')
  const live = useAppViewExternalStore(subscribeToBotChanges, readLiveBotHostIds)
  const shared = useSharedBotHosts()
  const roomId = useAppStoreFields(SEAM_FRONT_TAB_FIELDS, selectActiveBotGroupRoomId)
  const applies = enabled && !isSecondaryAppWindow()
  const stays = useShallow((ids: ReadonlySet<string>) => ids)(new Set(kept))
  const room = useMemo(
    () =>
      roomId &&
      saved.find((entry) => entry.kind === 'group' && findBotGroupRoom([entry.group], roomId)),
    [saved, roomId]
  )
  const front = useShallow((ids: ReadonlySet<string>) => ids)(
    new Set(room ? [...openIds, room.id] : openIds)
  )
  const listedIds = useMemo(() => new Set(listed.map(({ id }) => id)), [listed])
  return useMemo(() => {
    if (!applies) {
      return {
        shown: listed,
        behind: NOTHING_BEHIND,
        folds: NO_FOLDS,
        front,
        servers: NO_SERVERS,
        listed: listedIds
      }
    }
    const isShared = (hostId: ExecutionHostId): boolean =>
      shared.length > 0 && isSharedBotHost(hostId)
    const mains = mainBotsByHost(saved, choices, isShared)
    const servers = serversByHost(saved, choices, isShared)
    const byId = new Map(saved.map((entry) => [entry.id, entry]))
    const folds = new Map<string, boolean>()
    for (const [hostId, main] of mains) {
      const entry = byId.get(main)
      if (entry && live.includes(hostId) && !poppedOut.has(main)) {
        // Out of sight, nothing can stand under it; folded itself, a bot shows nothing there.
        const shut =
          collapsed.has(BOTS_GROUP_KEY) ||
          outOfSight.has(main) ||
          (entry.kind === 'bot' &&
            collapsed.has(getLineageGroupKey(folderWorkspaceKey(entry.home.id))))
        folds.set(main, openHosts.includes(hostId) && !shut)
      }
    }
    const underMain = (id: string): boolean => {
      const entry = byId.get(id)
      const main = entry && mains.get(mainBotEntryHost(entry))
      return main !== undefined && folds.get(main) === true
    }
    const listedToo = [...front, ...(foundId ? [foundId] : [])].filter((id) => !underMain(id))
    return {
      ...putBehindMain(listed, mains, new Set([...stays, ...listedToo])),
      folds,
      front,
      servers,
      listed: listedIds
    }
  }, [
    applies,
    saved,
    listed,
    choices,
    shared,
    stays,
    front,
    foundId,
    openHosts,
    collapsed,
    live,
    poppedOut,
    outOfSight,
    listedIds
  ])
}

/** What the rows behind a main one say, for that main one. */
export function useMainBots(
  {
    behind,
    folds,
    front,
    servers,
    listed
  }: Pick<MainBots, 'behind' | 'folds' | 'front' | 'servers' | 'listed'>,
  saved: readonly Entry[],
  factOf: ReadonlyMap<string, Pick<BotPreviewFacts, 'status'> & { hostDown: unknown }>,
  /** Bots with a worker that failed. */
  workerFailed: ReadonlySet<string>,
  permissions: BotAskPanes
): MainBots {
  const hidden = useMemo(() => [...behind.values()].flat(), [behind])
  const groups = useMemo(
    () => saved.flatMap((entry) => (entry.kind === 'group' ? [entry] : [])),
    [saved]
  )
  const rooms = useRoomStatuses(groups)
  const found = new Map<string, BehindState>(rooms)
  for (const { id } of saved) {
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
  const allGroups = useMemo(() => groups.map(({ group }) => group), [groups])
  const byId = useMemo(() => new Map(saved.map((entry) => [entry.id, entry])), [saved])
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
    () => ({
      behind,
      folds,
      front,
      servers,
      saved: byId,
      listed,
      states,
      permissions: asks,
      groups: allGroups,
      mainBots
    }),
    [behind, folds, front, servers, byId, listed, states, asks, allGroups, mainBots]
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
  const hostId = entries[0] && mainBotEntryHost(entries[0])
  const open = hostId && all?.folds.get(mainId)
  /** Those it speaks for: open, each speaks for itself. */
  const told = open ? NO_ENTRIES : entries
  const asking = told.filter(({ id }) => counts.has(id))
  const [first, ...more] = asking.map((entry) =>
    entry.kind === 'bot' ? entry.bot.name : entry.group.name
  )
  const unread = told.filter(({ home }) => home.isUnread)
  const states = told.flatMap(({ id }) => {
    const state = all?.states.get(id)
    return state ? [state === 'worker-failed' ? 'failed' : state] : []
  })
  return {
    entries,
    counts,
    states: all?.states ?? NO_STATES,
    front: all?.front ?? NO_FRONT,
    /** Opens those behind it under it; null while there is nothing to open. */
    fold: hostId && open !== undefined ? { open, onToggle: () => toggleMainBot(hostId) } : null,
    needsYou: told.reduce((sum, { id }) => sum + (counts.get(id) ?? 0), 0),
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
