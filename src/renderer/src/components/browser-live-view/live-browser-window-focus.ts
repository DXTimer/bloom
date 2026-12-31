export function liveBrowserWindowId(sessionId: string): string {
  return `live-browser-${sessionId.replace(/[^\w-]/g, '-')}`
}

let requested: string | null = null

/** The window this chat opens next takes the keyboard: its label was pressed with a key. */
export function requestLiveBrowserFocus(sessionId: string): void {
  requested = sessionId
}

export function takeLiveBrowserFocusRequest(sessionId: string): boolean {
  const mine = requested === sessionId
  if (mine) {
    requested = null
  }
  return mine
}
