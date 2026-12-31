import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import {
  suggest,
  SUGGEST_REFUSALS,
  type SuggestInput,
  type SuggestOutcome
} from './bot-look-around-state'
import { readSubject } from './bot-suggestion-subject-reads'
import { subjectsOfInput, type SuggestionSubject } from './bot-suggestion-subjects'

/** Saves a next step from `orca bot suggest` or the run's own tool, under the same checks, with how
 *  what it is about stands now. */
export async function suggestFromLook(
  runtime: OrcaRuntimeService,
  sessionId: string,
  input: SuggestInput
): Promise<SuggestOutcome> {
  const store = runtime.parts.bots.lookAround
  if (!store.botOfLook(sessionId)) {
    return { ok: false, refusal: SUGGEST_REFUSALS.notALook }
  }
  const subjects: SuggestionSubject[] = []
  for (const subject of subjectsOfInput(input)) {
    const was = await readSubject(runtime, subject, true)
    if (was === 'missing') {
      return {
        ok: false,
        refusal: `There is no ${subject.kind} ${subject.ref} here. Check it and suggest again, or leave it out.`
      }
    }
    subjects.push(was ? { ...subject, was } : subject)
  }
  // Read again: the look may have ended meanwhile.
  const botId = store.botOfLook(sessionId)
  return botId
    ? store.update(botId, (state) => {
        const next = suggest(state, sessionId, input, Date.now(), subjects)
        return { state: next.state, result: next.outcome }
      })
    : { ok: false, refusal: SUGGEST_REFUSALS.notALook }
}
