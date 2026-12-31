import { AsyncLocalStorage } from 'node:async_hooks'
import type { BrowserAgentStep } from '#shared/browser/automation/browser-agent-activity-contract'
import { isPlainRecord } from '#shared/validation/plain-record'

type Kind = BrowserAgentStep['kind']
type Command = { name: string; params: Record<string, unknown> }

const MAX_TARGET_LENGTH = 60

const runningCommand = new AsyncLocalStorage<Command>()

/** Keeps which browser command runs, so the page's queue can say what it does. */
export function runAsBrowserCommand<T>(name: string, params: unknown, run: () => T): T {
  return runningCommand.run({ name, params: isPlainRecord(params) ? params : {} }, run)
}

const KIND_BY_COMMAND: Record<string, Kind> = {
  browserGoto: 'open',
  browserBack: 'back',
  browserForward: 'forward',
  browserReload: 'reload',
  browserClick: 'click',
  browserDblclick: 'click',
  browserMouseClick: 'click',
  browserMouseDown: 'click',
  browserMouseUp: 'click',
  browserFill: 'type',
  browserType: 'type',
  browserClear: 'type',
  browserSelectAll: 'type',
  browserFocus: 'type',
  browserKeyboardInsertText: 'type',
  browserSelect: 'choose',
  browserCheck: 'tick',
  browserKeypress: 'press',
  browserScroll: 'scroll',
  browserScrollIntoView: 'scroll',
  browserMouseWheel: 'scroll',
  browserHover: 'point',
  browserMouseMove: 'point',
  browserHighlight: 'point',
  browserDrag: 'drag',
  browserUpload: 'upload',
  browserDropFiles: 'upload',
  browserDownload: 'download',
  browserScreenshot: 'look',
  browserFullScreenshot: 'look',
  browserPdf: 'look',
  browserSnapshot: 'read',
  browserGet: 'read',
  browserIs: 'read',
  browserConsoleLog: 'read',
  browserNetworkLog: 'read',
  browserWait: 'wait'
}

// `orca exec` hands these words to agent-browser as they are.
const KIND_BY_WORD: Record<string, Kind> = {
  open: 'open',
  goto: 'open',
  back: 'back',
  forward: 'forward',
  reload: 'reload',
  click: 'click',
  dblclick: 'click',
  fill: 'type',
  type: 'type',
  clear: 'type',
  focus: 'type',
  keyboard: 'type',
  select: 'choose',
  check: 'tick',
  uncheck: 'untick',
  press: 'press',
  key: 'press',
  scroll: 'scroll',
  scrollintoview: 'scroll',
  hover: 'point',
  drag: 'drag',
  upload: 'upload',
  download: 'download',
  screenshot: 'look',
  snapshot: 'read',
  get: 'read',
  is: 'read',
  text: 'read',
  wait: 'wait'
}

/** What the running command does. Values it types, chooses or presses stay out of it. */
export function currentBrowserStep(
  elementLabel: (element: string) => string | undefined
): BrowserAgentStep | undefined {
  const command = runningCommand.getStore()
  return command && describeBrowserStep(command, elementLabel)
}

export function describeBrowserStep(
  { name, params }: Command,
  elementLabel: (element: string) => string | undefined
): BrowserAgentStep {
  const text = (key: string): string | undefined => {
    const value = params[key]
    return typeof value === 'string' ? value : undefined
  }
  if (name === 'browserFind') {
    const label = text('locator') === 'role' || isSelector(text('locator')) ? '' : text('value')
    return step(KIND_BY_WORD[text('action') ?? ''] ?? 'work', label)
  }
  if (name === 'browserExec') {
    const [word = '', operand = ''] = (text('command') ?? '').trim().split(/\s+/)
    const kind = KIND_BY_WORD[word] ?? 'work'
    return step(kind, kind === 'open' ? siteOf(operand) : elementLabel(operand))
  }
  const kind = KIND_BY_COMMAND[name] ?? 'work'
  if (kind === 'open') {
    return step(kind, siteOf(text('url')))
  }
  if (kind === 'press') {
    // A key without a name is a typed character.
    const key = text('key') ?? ''
    return /^[A-Z][A-Za-z]+\d*$/.test(key) ? step(kind, key) : step('type')
  }
  const element = text('element') ?? text('selector') ?? text('from')
  return step(
    kind === 'tick' && params.checked === false ? 'untick' : kind,
    element === undefined ? undefined : elementLabel(element)
  )
}

function step(kind: Kind, target?: string): BrowserAgentStep {
  const label = target?.replace(/\s+/g, ' ').trim()
  if (!label) {
    return { kind }
  }
  return {
    kind,
    target:
      label.length > MAX_TARGET_LENGTH
        ? `${label.slice(0, MAX_TARGET_LENGTH - 1).trimEnd()}…`
        : label
  }
}

function isSelector(locator: string | undefined): boolean {
  return locator === 'css' || locator === 'testid' || locator === 'first' || locator === 'nth'
}

// Only the site: the rest of an address can hold a token.
function siteOf(url: string | undefined): string | undefined {
  try {
    return new URL(url && !/^[a-z][\w+.-]*:/i.test(url) ? `https://${url}` : (url ?? '')).host
  } catch {
    return undefined
  }
}
