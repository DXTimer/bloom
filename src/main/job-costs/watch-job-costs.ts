import {
  getStructuredAgentSessionHost,
  onStructuredAgentSessionHostChanged
} from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'

/** Loads the counting with the first chat host, so a start without chats stays light. */
export function watchJobCosts(runtime: OrcaRuntimeService): void {
  const start = (): void => {
    if (getStructuredAgentSessionHost()) {
      stop()
      import('./job-costs-runtime')
        .then(({ countJobCosts }) => countJobCosts(runtime))
        .catch((error: unknown) => console.warn('[job-costs] could not start counting', error))
    }
  }
  const stop = onStructuredAgentSessionHostChanged(start)
  start()
}
