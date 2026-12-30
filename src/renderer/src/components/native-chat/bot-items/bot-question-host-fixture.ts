// A host of one bot's items, in memory, behind the app's own RPC calls: what the owner answers and what
// the bot writes become events, checked as the real store checks them, and every open view hears of it.
import { stubBots } from '@/component-fixtures/fixture-bots'
import { emitBotsChangedWindowEvent } from '@/lib/bots-changed-window-event'
import type { Bot } from '#shared/bot-types'
import type { BotItem, BotItemEvent, BotItemStatus } from '#shared/bots/items/bot-items'
import { botItemEventId, parseBotItemEventId } from '#shared/bots/items/bot-items'
import { botItemWaitingAsk } from '#shared/bots/items/bot-item-question-answers'
import { botItemQuestionView } from '#shared/bots/items/bot-item-question-view'

export type FixtureQuestion = {
  prompt: string
  options: { label: string; detail?: string }[]
  recommended?: number
  multi?: true
}
type Stored = { item: BotItem; events: BotItemEvent[] }

export class BotQuestionHostFixture {
  /** Comments the host took, in order. */
  readonly comments: Record<string, unknown>[] = []
  /** The next comment fails as a lost connection does. */
  failNext = false
  /** Every comment call, the refused ones too. */
  calls = 0
  private readonly items = new Map<string, Stored>()
  private last = 10

  constructor(
    private readonly bot: Bot,
    private readonly now: number
  ) {}

  install(): void {
    stubBots([this.bot], undefined, { results: { 'pairedServerAsks.list': { cards: [] } } })
    const runtime = window.api.runtime
    const fallback = runtime.call
    Reflect.set(window.api, 'runtime', {
      ...runtime,
      call: async (request: Parameters<typeof fallback>[0]) => {
        const params: unknown = request.params
        const args = typeof params === 'object' && params !== null ? { ...params } : {}
        return request.method.startsWith('bots.items.owner.')
          ? this.answer(request.method, args)
          : fallback(request)
      }
    })
  }

  add(item: BotItem): void {
    this.items.set(item.uid, { item, events: [] })
  }

  read(uid: string): BotItem {
    const { item, events } = this.items.get(uid)!
    const asked = events.findLast(({ actor, data }) => actor.kind === 'bot' && 'ask' in data)
    const waiting = botItemWaitingAsk({ status: item.status }, events)
    return {
      ...item,
      question:
        item.status === 'needs_you' && asked
          ? botItemQuestionView(asked.id, asked.data, false, asked)
          : null,
      ...(waiting ? { waitingAsk: waiting.askId } : {}),
      lastEventId: events.at(-1)?.id ?? item.lastEventId
    }
  }

  write(
    uid: string,
    kind: BotItemEvent['kind'],
    data: Record<string, unknown>,
    by: 'bot' | 'owner' = 'bot'
  ): string {
    const stored = this.items.get(uid)!
    this.last += 1
    const id = botItemEventId(this.last)
    stored.events.push({
      id,
      kind,
      data,
      actor:
        by === 'owner'
          ? { kind: 'owner' }
          : { kind: 'bot', botId: this.bot.id, chatId: this.bot.chatSessionId ?? '' },
      at: this.now
    })
    return id
  }

  move(uid: string, to: BotItemStatus, by: 'bot' | 'owner' = 'bot', cause?: 'answer'): void {
    const stored = this.items.get(uid)!
    this.write(uid, 'status', { from: stored.item.status, to, ...(cause ? { cause } : {}) }, by)
    stored.item = { ...stored.item, status: to }
  }

  ask(uid: string, questions: FixtureQuestion[]): string {
    const text = questions.map(({ prompt }) => prompt).join('\n')
    const id = this.write(uid, 'commented', { text, ask: { questions } })
    this.move(uid, 'needs_you')
    return id
  }

  snooze(uid: string, until: number | null): void {
    const stored = this.items.get(uid)!
    this.write(uid, until === null ? 'unsnoozed' : 'snoozed', { until }, 'owner')
    stored.item = { ...stored.item, snoozedUntil: until }
  }

  tell(): void {
    emitBotsChangedWindowEvent(this.bot.hostId, { botIds: [this.bot.id], kinds: ['items'] })
  }

  private answer(method: string, args: Record<string, unknown>): unknown {
    if (method === 'bots.items.owner.list') {
      const items = [...this.items.keys()]
        .map((uid) => this.read(uid))
        .filter((item) => !args.needsYouOnly || item.status === 'needs_you')
      return { ok: true, result: { items, counts: {}, seenEventId: 'e0' } }
    }
    const uid = String(args.item)
    const stored = this.items.get(uid)
    if (!stored) {
      return { ok: false, error: { code: 'not_found', message: uid } }
    }
    if (method === 'bots.items.owner.show') {
      const after = typeof args.after === 'string' ? (parseBotItemEventId(args.after) ?? 0) : 0
      const events = stored.events.filter(({ id }) => (parseBotItemEventId(id) ?? 0) > after)
      return { ok: true, result: { item: this.read(uid), events } }
    }
    if (method !== 'bots.items.owner.comment') {
      return { ok: false, error: { code: 'method_not_found', message: method } }
    }
    this.calls += 1
    if (this.failNext) {
      this.failNext = false
      return { ok: false, error: { code: 'runtime_error', message: 'The connection dropped.' } }
    }
    const { questionId, text, requestId, plain, skipped } = args
    const waiting = this.read(uid).waitingAsk
    if (questionId !== undefined && questionId !== waiting) {
      return { ok: false, error: { code: 'item_changed', message: 'It has a new question.' } }
    }
    this.comments.push(args)
    const answers = !plain && waiting ? { answers: questionId ?? waiting } : {}
    const data = { text, requestId, ...answers, ...(plain ? { plain } : {}) }
    const eventId = this.write(
      uid,
      'commented',
      Array.isArray(skipped) ? { ...data, skipped } : data,
      'owner'
    )
    if (stored.item.status === 'needs_you' && !(plain && waiting)) {
      this.move(uid, 'working', 'owner', waiting ? 'answer' : undefined)
    }
    this.tell()
    return { ok: true, result: { eventId } }
  }
}
