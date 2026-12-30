// An item's question in its bot's Home Chat, beside the item in the right sidebar: both are the real
// views over one in-memory host, so an answer in either closes the other.
import { useRef, useState } from 'react'
import { defineFixture, type ComponentFixture } from '../../../component-fixtures/component-fixture'
import { NativeChatVisualOwnerContext } from '@/lib/agent-session/tab-identity/native-chat-visual-owner'
import { structuredAgentSessionDraftScopeKey } from '@/store/native-chat/drafts/native-chat-draft-scope'
import type { NativeChatComposerHandle } from '@/store/native-chat/mounted-composers/native-chat-composer-handle'
import { BotItemView } from '@/components/bots/items/BotItemView'
import type { Bot } from '#shared/bot-types'
import { makeTestBotItem } from '#shared/bots/items/bot-item.test-fixture'
import type { NativeChatMessage } from '#shared/native-chat/native-chat-types'
import { folderWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import { NativeChatMessageList } from '../NativeChatMessageList'
import {
  NATIVE_CHAT_APPEARANCE_ROOT_CLASS,
  nativeChatAppearanceStyle
} from '../appearance/native-chat-appearance-style'
import { NativeChatComposer } from '../composer/NativeChatComposer'
import { useNativeChatRootInputRouting } from '../composer/focus/use-native-chat-root-input-routing'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'
import type { NativeChatLiveSession } from '../session/terminal/read/native-chat-live-session-contract'
import { NativeChatWorkerDockFrame } from '../tools/tasks/dock/NativeChatWorkerDockFrame'
import {
  NativeChatWorkerChipHost,
  NativeChatWorkerChipSlot,
  WorkerChipPortal
} from '../tools/tasks/dock/worker-chip-slot'
import { running, Tray } from '../tools/tasks/dock/worker-dock-stack-fixture'
import { BotQuestionHostFixture, type FixtureQuestion } from './bot-question-host-fixture'

const NOW = Date.parse('2026-12-30T10:21:00')
const SESSION = 'builder-home'
// A page serves many fixtures and keeps what it read of an item, so each run has its own.
let UID = ''
let runs = 0
let clock = NOW
const bot: Bot = {
  id: 'builder',
  name: 'Bloom Builder',
  hostId: 'local',
  folder: 'builder',
  folderWorkspaceId: 'fw-builder',
  agent: 'claude',
  avatar: null,
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: SESSION,
  createdAt: 0,
  updatedAt: 0
}
const WORKSPACE_ID = folderWorkspaceKey(bot.folderWorkspaceId)
const owner = { target: { kind: 'local' as const }, sessionId: SESSION, worktreeId: WORKSPACE_ID }

const DESIGN: FixtureQuestion = {
  prompt: 'Which design should I build for the Bots list?',
  options: [
    { label: 'A: border and lines' },
    { label: 'B: border only' },
    { label: 'C: lines only' }
  ],
  recommended: 0
}
const FOLD: FixtureQuestion = {
  prompt: 'What should a folded bot still show?',
  options: [
    { label: 'Its picture' },
    { label: 'How many workers run' },
    { label: 'Its last line' }
  ],
  multi: true
}
const NAME: FixtureQuestion = { prompt: 'What should the section be called?', options: [] }

let host = new BotQuestionHostFixture(bot, NOW)
let asks: { id: string; questions: FixtureQuestion[] }[] = []

function ask(questions: FixtureQuestion[]): void {
  asks.push({ id: host.ask(UID, questions), questions })
}

function setUp(questions: FixtureQuestion[], after?: () => void): () => void {
  return () => {
    host = new BotQuestionHostFixture(bot, NOW)
    asks = []
    runs += 1
    UID = `item-bots-list-${runs}`
    clock = NOW
    host.install()
    host.add(
      makeTestBotItem(3, {
        uid: UID,
        title: 'Show which chats and workers belong to a bot',
        owner: { botId: bot.id, name: bot.name },
        chat: { id: SESSION, kind: 'home', title: 'Home Chat' },
        createdAt: NOW
      })
    )
    ask(questions)
    after?.()
  }
}

function say(id: string, role: 'user' | 'assistant', text: string): NativeChatMessage {
  return {
    id,
    role,
    source: 'transcript',
    timestamp: (clock += 1000),
    blocks: [{ type: 'text', text }]
  }
}

function call(id: string, command: string): NativeChatMessage {
  return {
    id,
    role: 'assistant',
    source: 'transcript',
    timestamp: (clock += 1000),
    blocks: [
      { type: 'tool-call', name: 'Bash', input: { command }, callId: id, state: 'completed' },
      { type: 'tool-result', output: 'done', callId: id, isError: false }
    ]
  }
}

/** As the host writes it while the turn still runs: before the words that explain the question. */
function askNote({ id, questions }: (typeof asks)[number]): NativeChatMessage {
  const item = { uid: UID, number: 3, title: 'Show which chats and workers belong to a bot' }
  const text = questions.map(({ prompt }) => prompt).join('\n')
  return {
    id: `note-${id}`,
    role: 'system',
    source: 'transcript',
    timestamp: (clock += 1000),
    blocks: [],
    botItemNote: {
      noteId: `note-${id}`,
      by: 'bot',
      entries: [
        { ...item, status: 'needs_you', event: 'commented', text, question: { id, text } },
        { ...item, status: 'needs_you', event: 'status', from: 'working', to: 'needs_you' }
      ]
    }
  }
}

function conversation(turnsAfter: number): NativeChatMessage[] {
  return [
    say('you-0', 'user', 'The Bots list is hard to read. Which chats belong to which bot?'),
    call('look', 'rg -n "BotRow" src/renderer'),
    ...asks.flatMap((asked, index) => [
      askNote(asked),
      call(`set-${index}`, 'orca bot item set 3 --status needs-you')
    ]),
    say(
      'bot-0',
      'assistant',
      'I drew three versions. A puts a border around each bot and draws lines from Home Chat to its workers. B has only the border, C only the lines.\n\nI’d go with A, which is your idea.'
    ),
    ...Array.from({ length: turnsAfter }, (_, index) => [
      say(`you-${index + 1}`, 'user', `And how is step ${index + 1} going?`),
      say(
        `bot-${index + 1}`,
        'assistant',
        `Step ${index + 1} is done. The checks pass, and the next step has started.`
      )
    ]).flat()
  ]
}

const transport: NativeChatStructuredComposerTransport = {
  capturePresentation: () => () => true,
  send: () => true,
  dispatchCommand: async () => ({ handled: false, accepted: false, error: null }),
  optionsSurface: {
    getSnapshot: () => [],
    setOption: async () => ({ snapshot: [] }),
    invokeAction: async () => ({ snapshot: [] }),
    subscribe: () => () => {}
  },
  optionSnapshot: [],
  onError: () => {},
  runtime: 'local',
  sessionId: SESSION,
  worktreeId: WORKSPACE_ID,
  runtimeEnvironmentId: null
}

function Chat({
  turnsAfter,
  chip,
  height
}: {
  turnsAfter: number
  chip: boolean
  height: number
}): React.JSX.Element {
  const [messages] = useState(() => conversation(turnsAfter))
  const composer = useRef<NativeChatComposerHandle>(null)
  const root = useRef<HTMLDivElement>(null)
  const routing = useNativeChatRootInputRouting({
    tabId: SESSION,
    rootRef: root,
    composerRef: composer,
    questionAnswerInputRef: useRef(null),
    composerReady: true,
    isVisible: true,
    isFocusedGroup: true
  })
  const session: NativeChatLiveSession = {
    agent: 'claude',
    sessionId: SESSION,
    status: 'ready',
    readPhase: 'ready',
    readCurrent: true,
    hasMore: false,
    loadingEarlier: false,
    olderHistoryGeneration: 0,
    loadEarlier: async () => 'exhausted',
    messages
  }
  const theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  return (
    <div
      ref={root}
      data-native-chat-root=""
      tabIndex={-1}
      {...routing}
      className={`${NATIVE_CHAT_APPEARANCE_ROOT_CLASS} relative flex min-w-0 flex-1 flex-col outline-none`}
      style={{ ...nativeChatAppearanceStyle({ theme }), height }}
    >
      <NativeChatWorkerChipHost
        chip={
          chip ? (
            <WorkerChipPortal>
              <NativeChatWorkerDockFrame overlay>
                <Tray open={false} rows={running} />
              </NativeChatWorkerDockFrame>
            </WorkerChipPortal>
          ) : null
        }
      >
        <NativeChatMessageList
          session={session}
          isWorking={false}
          expandSignal={false}
          workerChip={<NativeChatWorkerChipSlot />}
        />
      </NativeChatWorkerChipHost>
      <NativeChatComposer
        ref={composer}
        terminalTabId={SESSION}
        paneKey={SESSION}
        draftScopeKey={structuredAgentSessionDraftScopeKey(SESSION)}
        targetPtyId={null}
        agent="claude"
        structuredTransport={transport}
      />
    </div>
  )
}

function Scene({
  turnsAfter = 0,
  chip = true,
  sidebar = false,
  height = 560
}: {
  turnsAfter?: number
  chip?: boolean
  sidebar?: boolean
  height?: number
}): React.JSX.Element {
  return (
    <NativeChatVisualOwnerContext.Provider value={owner}>
      <div className="flex rounded-lg border border-border">
        <Chat turnsAfter={turnsAfter} chip={chip} height={height} />
        {sidebar ? (
          <div
            data-fixture-sidebar=""
            className="@container/item-pane flex w-[400px] flex-col border-l border-border bg-sidebar pt-1.5"
            style={{ height }}
          >
            <BotItemView bot={bot} uid={UID} />
          </div>
        ) : null}
      </div>
    </NativeChatVisualOwnerContext.Provider>
  )
}

const settle = (ms = 500): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function press(root: ParentNode | null, words: string): void {
  const button = [...(root?.querySelectorAll('button') ?? [])].find((each) =>
    each.textContent?.includes(words)
  )
  if (!button) {
    throw new Error(`No button "${words}".`)
  }
  button.click()
}

const card = (frame: HTMLElement): HTMLElement | null =>
  frame.querySelector('[data-bot-question-card]')

function expect(holds: boolean, what: string): void {
  if (!holds) {
    throw new Error(what)
  }
}

function key(target: Element | null, value: string): void {
  target?.dispatchEvent(
    new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true })
  )
}

function scene(
  questions: FixtureQuestion[],
  props: React.ComponentProps<typeof Scene> = {},
  rest: Partial<ComponentFixture> & { after?: () => void } = {}
): ComponentFixture {
  const { after, ...fixture } = rest
  return {
    width: props.sidebar ? 1180 : 780,
    look: 'studio',
    store: { workspaceSessionReady: true, activeWorktreeId: WORKSPACE_ID },
    setup: setUp(questions, after),
    render: () => <Scene {...props} />,
    interact: () => settle(),
    ...fixture
  }
}

export const open = defineFixture(scene([DESIGN]))
export const openNarrow = defineFixture(scene([DESIGN], {}, { width: 372 }))
export const several = defineFixture(scene([DESIGN, FOLD, NAME], { height: 620 }))
export const ownWords = defineFixture(scene([NAME]))

/** Answered by one click in the chat; the bot then moves on and says so on the item. */
export const answeredHere = defineFixture(
  scene(
    [DESIGN],
    { sidebar: true },
    {
      interact: async (frame) => {
        await settle()
        const option = card(frame)
        press(option, 'A: border and lines')
        // A second press before the card closes must send nothing.
        option?.querySelectorAll<HTMLButtonElement>('button').forEach((each) => each.click())
        await settle()
        expect(host.calls === 1, `Sent ${host.calls} answers, not 1.`)
        expect(!card(frame), 'The answered card is still open.')
        const itemBox = frame.querySelector('[data-fixture-sidebar] [contenteditable]')
        expect(!itemBox?.textContent?.trim(), 'The second press left its words in the item’s box.')
        host.write(UID, 'commented', { text: 'Building A now. I’ll show it in Bloom Dev first.' })
        host.tell()
        await settle(900)
        expect(frame.innerText.includes('Building A now'), 'The reply is not shown.')
      }
    }
  )
)

/** Answered in the sidebar: the chat's card closes. */
export const answeredInSidebar = defineFixture(
  scene(
    [DESIGN],
    { sidebar: true },
    {
      interact: async (frame) => {
        await settle()
        press(frame.querySelector('[data-fixture-sidebar]'), 'B: border only')
        await settle()
        expect(!card(frame) && host.comments.length === 1, 'The chat card stayed open.')
      }
    }
  )
)

/** A number key answers while the card has focus, and is text in the message box. */
export const answeredByKey = defineFixture(
  scene(
    [DESIGN],
    {},
    {
      interact: async (frame) => {
        await settle()
        const box = frame.querySelector<HTMLElement>('[contenteditable]')
        box?.focus()
        key(box, '2')
        await settle(100)
        expect(host.comments.length === 0, 'A digit in the message box answered.')
        card(frame)?.focus()
        key(card(frame), '3')
        await settle()
        expect(host.comments[0]?.text === 'C: lines only', 'Key 3 did not answer C.')
      }
    }
  )
)

/** The owner typed the answer in the chat and the bot moved the item on: the card claims no answer. */
export const recordedByBot = defineFixture(
  scene(
    [DESIGN],
    {},
    {
      interact: async (frame) => {
        await settle()
        host.write(UID, 'commented', { text: 'You chose A in the chat. Building it now.' })
        host.move(UID, 'working')
        host.tell()
        await settle(900)
        expect(!card(frame), 'The card stayed open.')
      }
    }
  )
)

/** Asked again in the same turn: only the newer question takes an answer. */
export const replaced = defineFixture(
  scene([DESIGN], {}, { after: () => ask([{ ...DESIGN, prompt: 'A or B for the Bots list?' }]) })
)

export const snoozed = defineFixture(
  scene([DESIGN], {}, { after: () => host.snooze(UID, Date.now() + 26 * 3_600_000) })
)

/** Change after the answer: the item opens on a comment to finish, and nothing is sent. */
export const changing = defineFixture(
  scene(
    [DESIGN],
    { sidebar: true },
    {
      interact: async (frame) => {
        await settle()
        press(card(frame), 'A: border and lines')
        await settle()
        press(frame.querySelector('[data-bot-question-state="closed"]'), 'Change')
        await settle()
        const itemBox = frame.querySelector('[data-fixture-sidebar] [contenteditable]')
        expect(Boolean(itemBox?.textContent?.includes('Change my answer')), 'No comment to finish.')
        expect(host.comments.length === 1, 'Change sent something by itself.')
      }
    }
  )
)

export const done = defineFixture(
  scene(
    [DESIGN],
    {},
    {
      interact: async (frame) => {
        await settle()
        press(card(frame), 'A: border and lines')
        await settle()
        host.write(UID, 'commented', { text: 'Done: the border and the lines are in Bloom Dev.' })
        host.move(UID, 'done')
        host.tell()
        await settle(900)
      }
    }
  )
)

export const notSent = defineFixture(
  scene(
    [DESIGN],
    {},
    {
      after: () => {
        host.failNext = true
      },
      interact: async (frame) => {
        await settle()
        press(card(frame), 'A: border and lines')
        await settle()
      }
    }
  )
)

/** Pick, then change it before the rest is answered; the last answer sends all as one comment. */
export const severalAnswered = defineFixture(
  scene(
    [DESIGN, FOLD],
    { sidebar: true, height: 620 },
    {
      interact: async (frame) => {
        await settle()
        press(card(frame), 'B: border only')
        await settle(200)
        press(card(frame), 'How many workers run')
        press(card(frame), 'Its picture')
        await settle(200)
        press(card(frame), 'Send')
        await settle()
        expect(host.comments.length === 1 && !card(frame), 'Several answers did not go as one.')
      }
    }
  )
)

/** Long after the question: its card is far above, so the button beside the worker chip leads to it. */
export const scrolledAway = defineFixture(scene([DESIGN], { turnsAfter: 30 }))
export const scrolledAwayNarrow = defineFixture(scene([DESIGN], { turnsAfter: 30 }, { width: 372 }))
export const scrolledAwayAlone = defineFixture(scene([DESIGN], { turnsAfter: 30, chip: false }))
export const scrolledBack = defineFixture(
  scene(
    [DESIGN],
    { turnsAfter: 30 },
    {
      interact: async (frame) => {
        await settle()
        frame.querySelector<HTMLButtonElement>('[data-native-chat-open-questions]')?.click()
        await settle(900)
        expect(Boolean(card(frame)), 'The card is not drawn.')
        expect(!frame.querySelector('[data-native-chat-open-questions]'), 'The button stayed.')
      }
    }
  )
)
export const openInOrcaLook = defineFixture(scene([DESIGN], {}, { look: undefined }))
