// What a suggestion is about, and when that makes it out of date. Pure: the states come from
// `bot-suggestion-subject-reads.ts`.
import { botItemPrRefOfUrl } from '../../../shared/bots/items/bot-items'
import type { BotLookState, StoredSuggestion, SuggestInput } from './bot-look-around-state'

export const SUBJECT_KINDS = ['item', 'worker', 'workspace', 'automation', 'pr'] as const
/** `waiting`: an open item that is not in progress; `failed`: ended without its result; `off`: an
 *  automation that is turned off. */
export const SUBJECT_STATES = ['idle', 'waiting', 'running', 'finished', 'failed', 'off'] as const
export type SubjectState = (typeof SUBJECT_STATES)[number]

export type SuggestionSubject = {
  kind: (typeof SUBJECT_KINDS)[number]
  ref: string
  /** Its state when it was suggested; absent until it could be read. */
  was?: SubjectState
}

/** Null: it can't be read now, which proves nothing. */
export type SubjectRead = SubjectState | null

export const subjectKey = ({ kind, ref }: Pick<SuggestionSubject, 'kind' | 'ref'>): string =>
  `${kind}:${ref}`

/** Named by the look, or by a link to a pull request; never read from a suggestion's words. */
export function subjectsOfInput(
  input: Pick<SuggestInput, 'item' | 'worker' | 'workspace' | 'automation' | 'link'>
): SuggestionSubject[] {
  const pr = input.link ? botItemPrRefOfUrl(input.link) : null
  return [
    ...(input.item ? [{ kind: 'item' as const, ref: String(input.item) }] : []),
    ...(input.worker
      ? [{ kind: 'worker' as const, ref: input.worker.replace(/^dispatch:/, '') }]
      : []),
    ...(input.workspace
      ? [{ kind: 'workspace' as const, ref: input.workspace.replace(/^id:/, '') }]
      : []),
    ...(input.automation ? [{ kind: 'automation' as const, ref: input.automation }] : []),
    ...(pr ? [{ kind: 'pr' as const, ref: pr }] : [])
  ]
}

/** Older suggestions name nothing, but a link to a pull request is one all the same. */
export function subjectsOf(entry: StoredSuggestion): readonly SuggestionSubject[] {
  return entry.subjects ?? subjectsOfInput({ link: entry.link })
}

/** Only a change since it was suggested counts, so "check the finished work" stays listed. */
function movedOn(was: SubjectState, now: SubjectState): boolean {
  return (
    was !== now &&
    (now === 'finished' ||
      now === 'running' ||
      now === 'off' ||
      // Goes on again: taken up, turned back on, or its last run went well.
      was === 'waiting' ||
      was === 'off' ||
      was === 'failed')
  )
}

/** Takes the open suggestions off the list whose subject finished, was canceled or runs again. One
 *  from before suggestions named a subject also goes once its owner talked with the bot after it. */
export function settleSuggestions(
  state: BotLookState,
  reads: ReadonlyMap<string, SubjectRead>,
  ownerSpokeAt: number,
  now: number
): BotLookState {
  let changed = false
  const suggestions = state.suggestions.map((entry): StoredSuggestion => {
    if (entry.status !== 'open') {
      return entry
    }
    const subjects = subjectsOf(entry)
    const readOf = (subject: SuggestionSubject) => reads.get(subjectKey(subject)) ?? null
    const gone =
      (entry.subjects === undefined && ownerSpokeAt > entry.createdAt) ||
      subjects.some((subject) => {
        const read = readOf(subject)
        return subject.was !== undefined && read !== null && movedOn(subject.was, read)
      })
    if (gone) {
      changed = true
      return { ...entry, status: 'replaced', resolvedAt: now }
    }
    if (!entry.subjects?.some((subject) => subject.was === undefined && readOf(subject))) {
      return entry
    }
    changed = true
    return {
      ...entry,
      subjects: entry.subjects.map((subject) => {
        const read = readOf(subject)
        return subject.was === undefined && read ? { ...subject, was: read } : subject
      })
    }
  })
  return changed ? { ...state, suggestions } : state
}
