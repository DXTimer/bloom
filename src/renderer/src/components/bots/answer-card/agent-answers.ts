import { create } from 'zustand'
import type { AgentSessionQuestionAnswer } from '#shared/agent-session/requests/prompts/agent-session-question-answer'

/** One question line's answer: what the host gets, and the words the card says. */
export type AgentAnswerLine = { answer: AgentSessionQuestionAnswer; words: string }
type AgentAnswer = {
  /** The lines answered so far, of an ask with several questions. */
  lines: readonly AgentAnswerLine[]
  state: 'answering' | 'sending' | 'sent'
}

const KEPT = 50

/** By ask, outside any card: one that closes meanwhile returns to the same question, and none sends twice. */
export const useAgentAnswers = create<{ byAsk: ReadonlyMap<string, AgentAnswer> }>()(() => ({
  byAsk: new Map()
}))

function put(ask: string, answer: AgentAnswer): void {
  const byAsk = new Map(useAgentAnswers.getState().byAsk)
  byAsk.delete(ask)
  byAsk.set(ask, answer)
  for (const [key, { state }] of byAsk) {
    if (byAsk.size <= KEPT) {
      break
    }
    if (state !== 'sending') {
      byAsk.delete(key)
    }
  }
  useAgentAnswers.setState({ byAsk })
}

export function keepAgentAnswerLines(ask: string, lines: readonly AgentAnswerLine[]): void {
  put(ask, { lines, state: 'answering' })
}

/** False when this ask's answer is already on its way or there, or the host did not take it. */
export async function sendAgentAnswer(
  ask: string,
  lines: readonly AgentAnswerLine[],
  send: (answers: AgentSessionQuestionAnswer[]) => Promise<unknown>
): Promise<boolean> {
  const now = useAgentAnswers.getState().byAsk.get(ask)
  if (now && now.state !== 'answering') {
    return false
  }
  put(ask, { lines, state: 'sending' })
  try {
    const taken = (await send(lines.map(({ answer }) => answer))) !== null
    put(ask, { lines: taken ? lines : lines.slice(0, -1), state: taken ? 'sent' : 'answering' })
    return taken
  } catch (error) {
    put(ask, { lines: lines.slice(0, -1), state: 'answering' })
    throw error
  }
}
