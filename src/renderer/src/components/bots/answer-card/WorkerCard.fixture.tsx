import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { stubAwaitedQuestion } from '@/component-fixtures/awaited-question-stubs'
import { fixtureServers } from '@/component-fixtures/fixture-servers'
import { defineFixture, type ComponentFixture } from '@/component-fixtures/component-fixture'
import { stubSessionPrompts, type FixturePrompt } from '@/component-fixtures/session-prompt-stubs'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import type { BotWorkspaceTask } from '#shared/bots/chat-tree/bot-chat-tree'
import { WorkerCard } from './WorkerCard'
import type { WorkerPlace } from './worker-server'

const MINUTE = 60_000
const NOW = Date.now()

type Case = {
  title: string
  status: Partial<AgentStatusEntry> & Pick<AgentStatusEntry, 'state'>
  chat?: FixturePrompt
  /** Asks without its turn waiting. */
  asks?: string
  task?: Partial<BotWorkspaceTask>
  doneAt?: number
  place?: WorkerPlace['hostId']
}

const CASES: Record<string, Case> = {
  finished: {
    title: 'Move the zoom bubble to the top centre',
    status: { state: 'done' },
    doneAt: NOW - 4 * MINUTE,
    chat: {
      kind: 'says',
      text: 'The zoom bubble is now **centred** in the window. It is in Bloom Dev, and its checks passed. Bloom was not touched and nothing was pushed.\n\n- It stays in the same place for every kind of zoom, also with side panels closed, in split view and in a narrow window.\n- It sits one row below the tab row, and `Reset` puts the zoom back to 100%.\n\nThe pictures are in the report, with the commit and the checks that ran.'
    }
  },
  busy: {
    title: 'Make the Terminal panel collapsible',
    status: {
      state: 'working',
      turnStartedAt: NOW - 4 * MINUTE - 5000,
      toolName: 'Bash',
      toolInput: 'pnpm test src/terminal'
    },
    chat: {
      kind: 'says',
      text: 'Folding works with and without an open terminal. Next I check that a running command goes on while the panel is folded.'
    }
  },
  failed: {
    title: 'Speed up the first start',
    status: { state: 'done' },
    task: { failed: true },
    chat: { kind: 'says', text: 'The build stopped: the disk is full, so I could not measure it.' }
  },
  silent: { title: 'Look for unused icons', status: { state: 'working', turnStartedAt: NOW } },
  options: {
    title: 'Clean up old files',
    status: { state: 'waiting' },
    chat: {
      kind: 'question',
      question: 'Should I also remove the backups from last month?',
      options: ['Yes, remove them', 'No, keep them (Recommended)']
    }
  },
  words: {
    title: 'Name the new section',
    status: { state: 'waiting' },
    chat: { kind: 'question', question: 'What should the section be called?' }
  },
  permission: {
    title: 'Clean up old files',
    status: { state: 'blocked' },
    chat: {
      kind: 'approval',
      title: 'Bash',
      detail: '{"command":"rm -rf ~/Backups/2026-11 && ls ~/Backups"}'
    }
  },
  asks: {
    title: 'Sort the settings',
    status: { state: 'waiting' },
    asks: 'Do you want the sections by name or by how often they are used?',
    chat: { kind: 'says', text: 'I sorted the first page.' }
  }
}

const SERVER = 'fixture-server'
const DOWN = 'fixture-server-down'

const busyOn = (title: string, place: WorkerPlace['hostId']): Case => ({
  title,
  place,
  status: { state: 'working', turnStartedAt: NOW - 9 * MINUTE },
  chat: { kind: 'says', text: 'I fix it and run the test again.' }
})

const PLACES: Record<string, Case> = {
  server: busyOn('Search: architecture, migration plan and a proof', `runtime:${SERVER}`),
  ssh: busyOn('Clean the logs', 'ssh:fixture-ssh'),
  down: busyOn('The store: repairs after the security review', `runtime:${DOWN}`),
  done: {
    ...busyOn('Move the backups', `runtime:${SERVER}`),
    status: { state: 'done' },
    doneAt: NOW - 4 * MINUTE
  }
}

const worktreeOf = (name: string): string => `worker-card-${name}`

function cards(names: readonly string[]): ComponentFixture {
  const shown = names.map((name) => ({ name, ...(CASES[name] ?? PLACES[name])! }))
  const entries = shown.map(({ name, status, title }): AgentStatusEntry => ({
    paneKey: chatPaneKey(worktreeOf(name)),
    worktreeId: worktreeOf(name),
    agentType: 'claude',
    prompt: title,
    updatedAt: NOW,
    stateStartedAt: NOW,
    stateHistory: [],
    structuredHostOwned: true,
    ...status
  }))
  return defineFixture({
    look: 'studio',
    width: 800,
    store: {
      ...fixtureServers([
        { id: SERVER, name: 'north-1' },
        { id: DOWN, name: 'north-2', lastAnswerAt: NOW - 40 * MINUTE }
      ]),
      sshTargetLabels: new Map([['fixture-ssh', 'old-mini']]),
      sshConnectionStates: new Map([
        [
          'fixture-ssh',
          { targetId: 'fixture-ssh', status: 'connected', error: null, reconnectAttempt: 0 }
        ]
      ]),
      agentStatusByPaneKey: acceptedAgentStatuses(entries.map((entry) => [entry.paneKey, entry]))
    },
    setup: () => {
      stubSessionPrompts(
        Object.fromEntries(
          shown.flatMap(({ name, chat }) => (chat ? [[worktreeOf(name), chat]] : []))
        )
      )
      for (const { name, asks } of shown) {
        if (asks) {
          stubAwaitedQuestion(worktreeOf(name), 'ask-1', asks)
        }
      }
    },
    render: () => (
      <div className="grid grid-cols-2 items-start gap-4 bg-background p-4">
        {shown.map(({ name, title, task, doneAt, place }) => (
          <div
            key={name}
            data-case={name}
            className="w-[360px] rounded-md border border-floating-border bg-floating-surface p-3 text-xs text-popover-foreground"
          >
            <WorkerCard
              worktreeId={worktreeOf(name)}
              executionHostId="local"
              place={{ hostId: place ?? 'local' }}
              title={title}
              task={{ title, sessionId: worktreeOf(name), ...task }}
              done={doneAt !== undefined}
              doneAt={doneAt}
              onOpenWorkspace={() => {}}
              onClose={() => {}}
            />
          </div>
        ))}
      </div>
    )
  })
}

export const states = cards(['finished', 'busy', 'failed', 'silent'])
export const asking = cards(['options', 'words', 'permission', 'asks'])
export const places = cards(['server', 'ssh', 'down', 'done'])
