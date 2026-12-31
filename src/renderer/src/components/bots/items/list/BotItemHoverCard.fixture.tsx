import { defineFixture, type ComponentFixture } from '@/component-fixtures/component-fixture'
import { fixtureServers } from '@/component-fixtures/fixture-servers'
import { stubSessionPrompts } from '@/component-fixtures/session-prompt-stubs'
import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import type { Bot } from '#shared/bot-types'
import { makeTestBotItem } from '#shared/bots/items/bot-item.test-fixture'
import type { BotItem } from '#shared/bots/items/bot-items'
import { BotItemHoverCard } from './BotItemHoverCard'
import type { ItemWorker } from './item-card-workers'

const MINUTE = 60_000
const NOW = Date.now()
const SERVER = 'fixture-server'

const BOT: Bot = {
  id: 'bot-fixture',
  name: 'Bloom Builder',
  hostId: 'local',
  folder: 'builder',
  folderWorkspaceId: 'fw-builder',
  agent: 'claude',
  avatar: null,
  paused: false,
  permissionMode: 'ask',
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  chatSessionId: 'chat-home',
  linear: null,
  github: null,
  createdAt: NOW,
  updatedAt: NOW
}

const worker = (ref: string, title: string, fields: Partial<ItemWorker> = {}): ItemWorker => ({
  kind: 'dispatch',
  ref,
  latest: null,
  title,
  agent: 'claude',
  state: 'working',
  host: null,
  startedAt: NOW - 9 * MINUTE,
  settledAt: null,
  report: null,
  pr: null,
  ...fields
})

const live = (ref: string, words: string): AgentStatusEntry => ({
  paneKey: chatPaneKey(ref),
  worktreeId: ref,
  agentType: 'claude',
  prompt: '',
  state: 'working',
  turnStartedAt: NOW - 9 * MINUTE,
  updatedAt: NOW,
  stateStartedAt: NOW,
  stateHistory: [],
  lastAssistantMessage: words,
  orchestration: { taskId: ref, dispatchId: ref }
})

/** What the worker on this computer uses, as if the window showed. */
function stubResources(): void {
  const usage = { cpu: 3.2, memory: 212 * 1024 * 1024 }
  Reflect.set(window.api, 'memory', {
    resourceWindowVisible: async () => true,
    onResourceWindowVisibility: () => () => {},
    getSnapshot: async () => ({
      collectedAt: Date.now(),
      worktrees: [{ ...usage, sessions: [], chats: [{ ...usage, agentSessionId: 'local' }] }]
    })
  })
}

function cards(items: readonly BotItem[], entries: readonly AgentStatusEntry[]): ComponentFixture {
  return defineFixture({
    look: 'studio',
    width: 800,
    store: {
      ...fixtureServers([{ id: SERVER, name: 'north-1' }]),
      agentStatusByPaneKey: acceptedAgentStatuses(entries.map((entry) => [entry.paneKey, entry]))
    },
    setup: () => {
      stubSessionPrompts({
        local: {
          kind: 'says',
          text: 'The pictures are right in light. Now I look at the dark ones.'
        }
      })
      stubResources()
    },
    render: () => (
      <div className="grid grid-cols-2 items-start gap-4 bg-background p-4">
        {items.map((item) => (
          <div
            key={item.uid}
            className="w-[360px] rounded-md border border-floating-border bg-floating-surface p-3 text-xs text-popover-foreground"
          >
            <BotItemHoverCard
              bot={BOT}
              item={item}
              question={item.question}
              waitingCard={null}
              wait={item.wait}
              quiet={false}
              now={NOW}
              onOpen={() => {}}
              onClose={() => {}}
            />
          </div>
        ))}
      </div>
    )
  })
}

export const working = cards(
  [
    makeTestBotItem(72, {
      title: 'A search page for the shop, hosted',
      links: [
        worker('remote', 'The facts from both servers, and step 2', {
          hostEnvironmentId: SERVER,
          host: 'north-1'
        })
      ]
    }),
    makeTestBotItem(73, {
      title: 'Show one main bot per server, the choice in Bot options',
      links: [
        worker('old', 'Look at the present list', {
          state: 'completed',
          settledAt: NOW - 90 * MINUTE,
          report: { subject: 'The list shows every bot of a server.', body: null }
        }),
        worker('older', 'Ask what the list must show', { state: 'completed', settledAt: 1 }),
        worker('local', 'Test it and bring it into Bloom Dev', { paneKey: chatPaneKey('local') }),
        worker('remote', 'Compare with the servers', { hostEnvironmentId: SERVER }),
        worker('failed', 'Try it on an old Mac', {
          state: 'failed',
          settledAt: NOW - 50 * MINUTE,
          reason: 'The old Mac did not answer.'
        })
      ]
    })
  ],
  [
    live('remote', 'I fix it and run the test again.'),
    live('local', 'The pictures are right in light.')
  ]
)

export const asking = cards(
  [
    makeTestBotItem(65, {
      title: 'Search, on a site',
      status: 'needs_you',
      question: {
        eventId: 'e2',
        text: 'Where should it run?',
        decisions: [
          {
            question: 'Where should it run?',
            replies: [
              { label: 'On north-1', recommended: true },
              { label: 'On a new server', recommended: false }
            ]
          }
        ]
      }
    }),
    makeTestBotItem(66, {
      title: 'Name the new page',
      status: 'needs_you',
      question: { eventId: 'e3', text: 'What should the page be called?' }
    }),
    makeTestBotItem(74, {
      title: 'Update Orca on north-1 and north-2',
      status: 'waiting',
      wait: { text: 'Waits for the release of Friday', at: NOW },
      descriptionSnippet: 'Both servers get the new version on the same evening.'
    })
  ],
  []
)
