import type { AppState } from '../store/types'
import type { RuntimeHostStatusSnapshot } from '../../../shared/remote-runtime/host-status/runtime-host-status'

/** Paired servers for a fixture; one with `lastAnswerAt` is out of reach since then. */
export function fixtureServers(
  servers: readonly { id: string; name: string; lastAnswerAt?: number }[]
): Pick<AppState, 'runtimeEnvironments' | 'runtimeStatusByEnvironmentId'> {
  return {
    runtimeEnvironments: servers.map(({ id, name }) => ({
      id,
      name,
      createdAt: 1,
      updatedAt: 1,
      lastUsedAt: null,
      runtimeId: null,
      endpoints: [],
      preferredEndpointId: ''
    })),
    runtimeStatusByEnvironmentId: new Map(
      servers.map(({ id, lastAnswerAt }) => {
        const isDown = lastAnswerAt !== undefined
        const snapshot: RuntimeHostStatusSnapshot = {
          environmentId: id,
          pairingRevision: 1,
          sequence: 1,
          checkedAt: 1,
          status: null,
          verification: isDown ? 'unavailable' : 'checking',
          transport: isDown ? 'disconnected' : 'ready',
          ...(isDown ? { lastAnswerAt } : {})
        }
        return [id, { status: null, checkedAt: 1, snapshot }]
      })
    )
  }
}
