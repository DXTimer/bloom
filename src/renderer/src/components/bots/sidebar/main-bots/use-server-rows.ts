import { use } from 'react'
import { mainBotEntryHost } from '#shared/bots/sidebar/bot-sidebar-main-bots'
import type { BotSidebarSelectionEntry as Entry } from '../ordering/use-bot-sidebar-selection'
import { separateRows, underOneRow } from './main-bot-choice'
import { MainBotsContext, NO_MAIN_BOTS } from './use-main-bots'

const named = (entry: Entry): { id: string; name: string } => ({
  id: entry.id,
  name: entry.kind === 'bot' ? entry.bot.name : entry.group.name
})

/** The server a row belongs to, and what its card and menu can do with the rows there; null for any other row. */
export function useServerRows(rowId: string) {
  const all = use(MainBotsContext) ?? NO_MAIN_BOTS
  const entry = all.saved.get(rowId)
  const server = entry && all.servers.get(mainBotEntryHost(entry))
  if (!entry || !server) {
    return null
  }
  const { hostId, rows, main, separate } = server
  const isMain = main === rowId
  // Under a row that a filter hides nothing would stand, so then it is a group that is listed.
  const mainEntry =
    rows.find(({ id }) => id === main && all.listed.has(id)) ??
    rows.find(({ id, kind }) => kind === 'group' && all.listed.has(id))
  // What a server's work comes together in is a group; without one, any bot can be it.
  const canBeMain = entry.kind === 'group' || !rows.some(({ kind }) => kind === 'group')
  return {
    hostId,
    rows,
    isMain,
    /** The one switch: what it does, the same place undoes. */
    toggle:
      separate && mainEntry
        ? { to: 'one' as const, run: () => underOneRow(hostId, named(mainEntry)) }
        : !separate && isMain
          ? { to: 'separate' as const, run: () => separateRows(hostId, rowId) }
          : null,
    makeMain: canBeMain && !isMain ? () => underOneRow(hostId, named(entry)) : null
  }
}
