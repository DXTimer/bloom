import { useCallback } from 'react'
import { toast } from 'sonner'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { translate } from '@/i18n/i18n'
import { useAgentStatusSelector } from '@/runtime/agent-status/use-agent-status'
import type { LiveBrowserPage } from '@/lib/browser/live-view/live-browser-pages'
import { stopAgentTurn } from './stop-agent-turn'

const isWorking = (entry: { state: string } | undefined): boolean =>
  entry !== undefined && entry.state !== 'done'

/** Whether the page's agent is in a turn, and the same Stop as the button in its own chat. */
export function useLiveBrowserAgent(
  live: Pick<LiveBrowserPage, 'sessionId'> | null,
  target: RuntimeClientTarget,
  /** The Stop of the chat the window is in, for that chat's own agent. */
  own: { sessionId: string; onStop: (() => void) | undefined } | null
): { working: boolean; stop: () => void } {
  const sessionId = live?.sessionId ?? null
  const isOwn = own !== null && own.sessionId === sessionId
  const othersWork = useAgentStatusSelector(
    sessionId && !isOwn ? chatPaneKey(sessionId) : null,
    isWorking
  )
  const ownStop = isOwn ? own.onStop : undefined
  const stop = useCallback(() => {
    if (isOwn) {
      ownStop?.()
    } else if (sessionId) {
      const failed = (): void => {
        toast.error(
          translate('components.browserLiveView.stopFailed', 'The agent could not be stopped.')
        )
      }
      void stopAgentTurn(target, sessionId).then((done) => done || failed(), failed)
    }
  }, [isOwn, ownStop, sessionId, target])
  return { working: isOwn ? ownStop !== undefined : othersWork, stop }
}
