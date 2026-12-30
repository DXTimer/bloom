import { describe, expect, it } from 'vitest'
import type { BotChatFold, BotChatTreeChat, BotChatTreeWorker } from '../chat-tree/bot-chat-tree'
import { botSidebarListedChats, type BotSidebarWorkspaceLike } from './bot-sidebar-chat-groups'
import { buildBotSidebarTree, finishedBotWorkspaces } from './bot-sidebar-tree'
import { chatPaneKey } from '../../agent-session/view/chat-pane-address'

const running = (worktreeId: string): BotChatTreeWorker => ({
  key: worktreeId,
  title: worktreeId,
  state: 'running',
  startedAt: 1,
  worktreeId
})

function chat(chatId: string, tab: boolean, workers: string[]): BotChatTreeChat {
  return {
    chatId,
    title: chatId,
    origin: 'side',
    live: 'idle',
    lastActiveAt: 1,
    unread: false,
    closed: false,
    tab,
    running: workers.map(running),
    runningTotal: workers.length,
    finished: [],
    finishedTotal: 0,
    failedTotal: 0
  }
}

const made = (id: string): BotSidebarWorkspaceLike => ({ id, botOwner: { how: 'created' } })

describe('buildBotSidebarTree with the viewer’s live lines', () => {
  const home = (chatId = 'home'): BotChatTreeChat => ({ ...chat(chatId, true, []), origin: 'home' })
  const source = (tab = false) => chat('source', tab, [])

  const linesOf = (tree: ReturnType<typeof buildBotSidebarTree<BotSidebarWorkspaceLike>>) =>
    tree.chats.map((c) => [c.chat.chatId, c.lines.map((l) => l.id)])
  // What the sidebar draws: an open chat's lines, then the stray ones.
  const drawn = (tree: ReturnType<typeof buildBotSidebarTree<BotSidebarWorkspaceLike>>) => [
    ...tree.chats.flatMap((c) => (c.open ? c.lines.map((l) => l.id) : [])),
    ...tree.stray.map((l) => l.id)
  ]

  function viewLiveSideChat(
    folds: Partial<Record<string, BotChatFold>>,
    worker: Partial<BotChatTreeWorker> = {}
  ) {
    const side = source()
    side.running = [{ ...running('worker'), dispatchId: 'dispatch', ...worker }]
    side.runningTotal = 1
    const chats = [home(), side]
    return buildBotSidebarTree({
      chats,
      listedChats: botSidebarListedChats(chats, [
        { paneKey: chatPaneKey('source'), title: 'Source' }
      ]),
      workspaces: [made('worker')],
      workspaceChats: { worker: 'source' },
      lineLive: new Map([['worker', 1]]),
      foldOf: (chatId) => folds[chatId],
      stepsOf: () => 0,
      activeLineId: 'worker'
    })
  }

  it.each<Partial<BotChatTreeWorker>>([
    { state: 'running' },
    { state: 'needs-you' },
    { state: 'asking-bot' },
    { state: 'running', waitsOnBackground: true }
  ])(
    'keeps an unfinished dispatch under the viewer’s idle side chat without a tab: %o',
    (worker) => {
      const tree = viewLiveSideChat({ home: 'open', source: 'open' }, worker)
      expect(linesOf(tree)).toEqual([
        ['home', []],
        ['source', ['worker']]
      ])
      expect(drawn(tree)).toEqual(['worker'])
      expect(tree.stray).toEqual([])
      expect(tree.notes.size).toBe(0)
    }
  )

  it.each<Partial<BotChatTreeWorker>>([{ idle: true }, { state: 'unreachable' }])(
    'leaves a side chat without a tab unlisted when its worker is not active: %o',
    (worker) => {
      const tree = viewLiveSideChat({ home: 'open', source: 'open' }, worker)
      expect(tree.chats.map((c) => c.chat.chatId)).toEqual(['home'])
    }
  )

  it('draws the open line once, as a stray row, while its side chat without a tab is folded', () => {
    for (const home of [undefined, 'open'] as const) {
      const tree = viewLiveSideChat({ home })
      expect(drawn(tree)).toEqual(['worker'])
      expect(tree.stray.map((l) => l.id)).toEqual(['worker'])
    }
  })
})

// A wrong answer here draws a line that says a chat started work it did not, or a check on work that was cut off.
describe('buildBotSidebarTree on who started a line and whether it is finished', () => {
  const LOCAL = 'local\0'
  const home: BotChatTreeChat = { ...chat('home', true, []), origin: 'home' }
  const side = chat('side', true, [])
  const lines: BotSidebarWorkspaceLike[] = [
    made('by-home'),
    made('by-side'),
    { id: 'unknown' },
    { id: 'handed', botOwner: { how: 'handed-over' } },
    made('by-room')
  ]
  const treeOf = (input: Partial<Parameters<typeof buildBotSidebarTree>[0]>) =>
    buildBotSidebarTree({
      chats: [home, side],
      workspaces: lines,
      workspaceChats: {},
      foldOf: () => 'open',
      stepsOf: () => 5,
      activeLineId: null,
      ...input
    })
  const startedIn = (tree: ReturnType<typeof treeOf>) =>
    tree.chats.map((view) =>
      view.lines.filter((line) => tree.started.has(line)).map((line) => line.id)
    )

  it('knows only what a record names', () => {
    const tree = treeOf({
      workspaceChatsByHost: {
        [`${LOCAL}by-home`]: 'home',
        [`${LOCAL}by-side`]: 'side',
        [`${LOCAL}handed`]: 'home',
        [`${LOCAL}by-room`]: 'home'
      },
      roomWorkspaces: new Set(['by-room'])
    })
    expect(startedIn(tree)).toEqual([['by-home'], ['by-side']])
  })

  it('does not take an older host’s default for a record', () => {
    const tree = treeOf({
      chats: [{ ...home, running: [{ ...running('by-home'), dispatchId: 'd' }] }, side],
      workspaceChats: { 'by-home': 'home', 'by-side': 'side', unknown: 'home' }
    })
    expect(startedIn(tree)).toEqual([['by-home'], ['by-side']])
  })

  it('counts a worker as finished only once it reported', () => {
    const ended = (id: string, more: Partial<BotChatTreeWorker>): BotChatTreeWorker => ({
      ...running(id),
      state: 'done',
      ...more
    })
    const finished = [
      ended('reported', { settledAt: 2 }),
      ended('cut-off', {}),
      ended('failed', { state: 'failed', settledAt: 2 }),
      ended('again', { settledAt: 2 })
    ]
    const chats = [{ ...home, running: [running('again')], finished }]
    expect([...finishedBotWorkspaces(chats)]).toEqual([[`${LOCAL}reported`, { at: 2 }]])
  })
})

// A wrong answer here hides work that failed or waits on the owner.
describe('buildBotSidebarTree with finished workers behind a count', () => {
  const ids = ['asks', 'works', 'failed', 'cut-off', 'stays', 'open', 'done-1', 'done-2']
  const done = new Set(['asks', 'failed', 'stays', 'open', 'done-1', 'done-2'])
  const viewOf = (isOpen: boolean, shows = (_id: string): boolean => true) => {
    const home: BotChatTreeChat = {
      ...chat('home', true, []),
      origin: 'home',
      running: [running('works')],
      finished: [{ ...running('cut-off'), state: 'done' }]
    }
    const [view] = buildBotSidebarTree<BotSidebarWorkspaceLike>({
      chats: [home],
      workspaces: ids.map(made),
      workspaceChats: Object.fromEntries(ids.map((id) => [id, 'home'])),
      foldOf: () => 'open',
      stepsOf: () => 0,
      activeLineId: 'open',
      finished: {
        isDone: ({ id }) => done.has(id),
        isCalm: ({ id }) => id !== 'asks' && id !== 'failed',
        doneAt: ({ id }) => ({ 'done-1': 1, 'done-2': 2 })[id],
        shows: ({ id }) => shows(id),
        placeOf: ({ id }) => ({ stays: 0, works: 1 })[id],
        isOpen: () => isOpen,
        stepsOf: () => 0
      }
    }).chats
    return { lines: view!.lines.map(({ id }) => id), finished: view!.finished }
  }

  it('keeps every line that says something, and the open one, before the count', () => {
    const { lines, finished } = viewOf(false)
    // The two that hold their place do so in their order.
    expect(lines).toEqual(['stays', 'asks', 'failed', 'cut-off', 'works', 'open'])
    expect(finished?.all.map(({ id }) => id)).toEqual(['done-2', 'done-1'])
    expect(finished?.lines).toEqual([])
  })

  it('lists the finished ones once opened, newest first, one without a time last', () => {
    const { lines, finished } = viewOf(true)
    expect(lines).toEqual(['stays', 'asks', 'failed', 'cut-off', 'works'])
    expect(finished?.lines.map(({ id }) => id)).toEqual(['done-2', 'done-1', 'open'])
  })

  it('leaves out what the filter does, but never the open one or one that says something', () => {
    for (const isOpen of [false, true]) {
      const { lines, finished } = viewOf(isOpen, () => false)
      expect(lines).toEqual(['stays', 'asks', 'failed', 'cut-off', 'works', 'open'])
      expect(finished).toBeNull()
    }
    expect(viewOf(false, (id) => id === 'done-1').finished?.all).toHaveLength(1)
  })
})
