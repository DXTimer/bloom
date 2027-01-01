import { isPlayableLink } from '#shared/player/player-links'
import { webviewRegistry } from '@/lib/browser/guest/webview-registry'
import { playerShown, sendToPlayer } from './player-store'

export const canPlayInPlayer = (url: string | null | undefined): url is string =>
  Boolean(url) && playerShown() && isPlayableLink(url ?? '')

/** The video goes on in the player where the tab was, and the tab stops, so it never plays twice. */
export async function sendTabToPlayer(pageId: string, url: string): Promise<void> {
  const at: unknown = await webviewRegistry
    .get(pageId)
    ?.executeJavaScript(
      `(() => { const video = document.querySelector('video'); video?.pause(); return video?.currentTime })()`
    )
    .catch(() => undefined)
  await sendToPlayer(url, typeof at === 'number' && at > 1 ? at : undefined)
}
