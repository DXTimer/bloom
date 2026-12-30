// The item page in the right sidebar while its agent asks: one question, several, pick-several, and
// none, in the Studio look at the panel's usual width and at its narrowest.
import {
  defineFixture,
  type ComponentFixture
} from '../../../../component-fixtures/component-fixture'
import { fixtureCos } from '../../../../component-fixtures/fixture-bot-panel'
import { stubBots } from '../../../../component-fixtures/fixture-bots'
import { makeTestBotItem } from '../../../../../../shared/bots/items/bot-item.test-fixture'
import { botItemQuestionView } from '../../../../../../shared/bots/items/bot-item-question-view'
import type { BotItem, BotItemEvent } from '../../../../../../shared/bots/items/bot-items'
import { updateNativeChatComposerDraft } from '@/store/native-chat/drafts/native-chat-composer-draft-store'
import { botItemCommentDraftScope } from '../comments/bot-item-comment-draft'
import { BotItemPaneFrame } from '../BotItemPane'
import { BotItemBody } from '../BotItemView'
import type { BotItemWalkState } from '../use-bot-item-walk'

const AT = Date.parse('2026-12-30T10:21:00')
const asker = { kind: 'bot' as const, botId: fixtureCos.id, chatId: 'chat-home' }
type Question = {
  prompt: string
  options: { label: string }[]
  recommended?: number
  multi?: true
}

const ONE: Question = {
  prompt: 'What should happen to the Bots and workers panel at the top right?',
  options: [
    { label: 'Remove it' },
    { label: 'Show it only when something needs you' },
    { label: 'Add a setting to hide it' },
    { label: 'Keep it' }
  ],
  recommended: 0
}
const TWO: Question = {
  prompt: 'Should the panel keep its own scroll?',
  options: [{ label: 'Yes' }, { label: 'No, let the page scroll' }],
  recommended: 1
}

function asking(uid: number, questions: Question[]): { item: BotItem; events: BotItemEvent[] } {
  const context =
    'I looked at how the panel works. Everything in it is also in the sidebar and in the tabs below it.'
  const data = {
    text: `${context}\n\n${questions.map(({ prompt }) => prompt).join('\n')}`,
    ...(questions.length ? { ask: { context, questions } } : {})
  }
  const asks = questions.length > 0
  const events: BotItemEvent[] = [
    { id: 'e1', kind: 'made', actor: asker, data: {}, at: AT - 600_000 },
    {
      id: 'e2',
      kind: 'commented',
      actor: asker,
      data: { text: 'A worker is reading how the panel is built.' },
      at: AT - 540_000
    },
    { id: 'e3', kind: 'commented', actor: asker, data, at: AT }
  ]
  const item = makeTestBotItem(5, {
    uid: `question-panel-${uid}`,
    title: 'Decide what to do with the Bots and workers panel at the top right',
    owner: { botId: fixtureCos.id, name: fixtureCos.name },
    description: 'The panel at the top right repeats what the sidebar already shows.',
    status: asks ? 'needs_you' : 'working',
    question: asks ? botItemQuestionView('e3', data, false, { actor: asker, at: AT }) : null,
    createdAt: AT,
    lastEventId: 'e3',
    links: [
      {
        kind: 'dispatch',
        ref: 'ctx_panel',
        latest: null,
        title: 'How the Bots and workers panel works today',
        state: 'completed',
        host: null,
        startedAt: AT - 500_000,
        settledAt: AT - 100_000,
        report: null,
        pr: null
      }
    ]
  })
  return { item, events }
}

function Panel({
  uid,
  questions,
  total = 1,
  height = 502
}: {
  uid: number
  questions: Question[]
  /** Items the arrows walk. */
  total?: number
  height?: number
}): React.JSX.Element {
  const { item, events } = asking(uid, questions)
  const walk: BotItemWalkState = {
    uid: item.uid,
    place: { index: 1, total },
    pending: false,
    failed: false,
    canStep: (direction) => direction === 1 && total > 1,
    open: () => {},
    step: () => {},
    retry: () => {},
    markGone: () => {},
    close: () => null
  }
  return (
    <div className="flex flex-col rounded-lg border border-border bg-sidebar" style={{ height }}>
      <BotItemPaneFrame walk={walk} offline={false} onBack={() => {}}>
        {({ comment, nav }) => (
          <BotItemBody
            commentRef={comment}
            nav={nav}
            bot={fixtureCos}
            item={item}
            view={{
              item,
              events,
              eventsRead: true,
              refreshed: true,
              hasEarlier: false,
              failed: false,
              deleted: false,
              loadEarlier: () => {},
              retry: () => {}
            }}
          />
        )}
      </BotItemPaneFrame>
    </div>
  )
}

// The frame's own padding is 32px: the owner's panel is 513px wide.
const OWNER_WIDTH = 545
const NARROW_WIDTH = 332

function panel(
  props: React.ComponentProps<typeof Panel>,
  rest: Partial<ComponentFixture> = {}
): ComponentFixture {
  return {
    width: OWNER_WIDTH,
    look: 'studio',
    setup: () => stubBots([fixtureCos]),
    render: () => <Panel {...props} />,
    ...rest
  }
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 300))

export const one = defineFixture(panel({ uid: 1, questions: [ONE] }))
export const oneNarrow = defineFixture(panel({ uid: 1, questions: [ONE] }, { width: NARROW_WIDTH }))
export const oneOfSeveralItems = defineFixture(panel({ uid: 1, questions: [ONE], total: 3 }))
export const oneOfSeveralItemsNarrow = defineFixture(
  panel({ uid: 1, questions: [ONE], total: 3 }, { width: NARROW_WIDTH })
)
export const several = defineFixture(panel({ uid: 2, questions: [ONE, TWO], total: 3 }))
export const pickSeveral = defineFixture(panel({ uid: 3, questions: [{ ...ONE, multi: true }] }))
export const ownWords = defineFixture(
  panel({ uid: 4, questions: [{ prompt: 'What should the panel be called?', options: [] }] })
)
export const noQuestion = defineFixture(panel({ uid: 5, questions: [] }))
export const noQuestionNarrow = defineFixture(
  panel({ uid: 5, questions: [] }, { width: NARROW_WIDTH })
)
export const boxFocused = defineFixture(
  panel(
    { uid: 6, questions: [ONE] },
    {
      interact: async (frame) => {
        frame.querySelector<HTMLElement>('[contenteditable]')?.focus()
        await settle()
      }
    }
  )
)
// Room for the question, not for all of its options: it opens on the question.
export const short = defineFixture(panel({ uid: 7, questions: [ONE], height: 250 }))
export const typing = defineFixture(
  panel(
    { uid: 8, questions: [ONE], total: 3 },
    {
      setup: () => {
        stubBots([fixtureCos])
        updateNativeChatComposerDraft(
          botItemCommentDraftScope(fixtureCos, 'question-panel-8'),
          {
            text: 'Remove it, but keep the button that opens the terminal, and move the worker list into the tab below.',
            images: []
          },
          'immediate'
        )
      }
    }
  )
)
export const inOrcaLook = defineFixture(panel({ uid: 1, questions: [ONE] }, { look: undefined }))
