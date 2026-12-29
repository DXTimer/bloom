import { canConnectSshStatus, isConnectingSshStatus } from '@/ssh/ssh-connection-recoverability'
import type { SshConnectionStatus } from '#shared/remote-runtime/ssh/ssh-types'

/** What a card's SSH mark says: a quiet glyph where nothing can be done, else the state of its button. */
export function sshHostMark(
  status: SshConnectionStatus | null,
  targetRemoved: boolean,
  inFlight: boolean
): 'host' | 'removed' | 'connecting' | 'failed' | 'offline' | null {
  // Live connection outranks stale removal; runtime-owned null status stays passive without claiming disconnection.
  if (status === null || status === 'connected') {
    return 'host'
  }
  // Removed hosts cannot reconnect; suppress failing Connect actions and treat removal as settled, not actionable error.
  if (targetRemoved) {
    return 'removed'
  }
  if (inFlight || isConnectingSshStatus(status)) {
    return 'connecting'
  }
  if (!canConnectSshStatus(status)) {
    return null
  }
  return status === 'error' || status === 'reconnection-failed' || status === 'auth-failed'
    ? 'failed'
    : 'offline'
}
