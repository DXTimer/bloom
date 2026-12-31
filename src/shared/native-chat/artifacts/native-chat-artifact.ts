/** A page (`::orca-visual`) or an image an agent's message shows, as the message names it. */
export type NativeChatArtifactSource =
  | { kind: 'page'; file: string; title: string | null }
  | { kind: 'image'; src: string; title: string | null }

export type NativeChatArtifact = NativeChatArtifactSource & {
  sessionId: string
  /** The message that shows it. */
  itemId: string
  /** When that message was written, in ms. */
  at: number
}

/** The same file shown again is the same artifact, at its newest message. */
export function nativeChatArtifactKey(artifact: NativeChatArtifact): string {
  return JSON.stringify([
    artifact.sessionId,
    artifact.kind,
    artifact.kind === 'page' ? artifact.file : artifact.src
  ])
}
