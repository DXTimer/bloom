import { isBrowserEngineSidecarLaunch } from '../callers/browser-engine-sidecar-launch'

// What a native app on this computer needs to stay current; every other method gets one reply.
const NATIVE_APP_STREAMS = [
  'agentSession.subscribe',
  'agentSession.subscribeStatus',
  'runtime.clientEvents.subscribe',
  'session.tabs.subscribeAll',
  'terminal.subscribe'
]

/** Methods that may stream over the private local socket; pages stream only out of a browser sidecar. */
export function localStreamingMethods(): ReadonlySet<string> {
  return new Set(
    isBrowserEngineSidecarLaunch()
      ? [...NATIVE_APP_STREAMS, 'browser.screencast']
      : NATIVE_APP_STREAMS
  )
}
