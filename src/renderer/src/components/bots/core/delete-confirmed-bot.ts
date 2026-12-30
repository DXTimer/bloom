import { deleteFolderWorkspaceUnlessUnsaved } from '@/components/sidebar/workspace-actions/deletion/folder-workspace-delete'
import { deleteBot } from '@/lib/bot-catalog'
import { useAppStore } from '@/store'
import { selectFolderWorkspaceOnHost } from '@/store/workspaces/catalog/folder-workspace-record-index'
import type { Bot } from '../../../../../shared/bot-types'
import { botErrorMessage } from './bot-presentation'

/** Deletes one already-confirmed bot and cleans up its home folder workspace; returns why it could not, or null. */
export async function deleteConfirmedBot(bot: Bot): Promise<string | null> {
  const home = selectFolderWorkspaceOnHost(
    useAppStore.getState(),
    bot.folderWorkspaceId,
    bot.hostId
  )
  try {
    if (!home) {
      // No home record here (its folder workspace isn't loaded): the bot alone is removed.
      await deleteBot(bot)
      return null
    }
    // The folder-workspace path guards unsaved files and clears the home's tabs; the bot owns the removal.
    // It reports a failed removal only as false, so the host's refusal is kept.
    let removeError: unknown
    let blocked: string | undefined
    const deleted = await deleteFolderWorkspaceUnlessUnsaved(
      useAppStore.getState,
      home.id,
      bot.hostId,
      {
        onBlocked: (message) => {
          blocked = message
        },
        remove: () =>
          deleteBot(bot).then(
            () => true,
            (error: unknown) => {
              removeError = error
              throw error
            }
          )
      }
    )
    return deleted ? null : (blocked ?? botErrorMessage(removeError))
  } catch (error) {
    return botErrorMessage(error)
  }
}
