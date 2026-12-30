// The delete popover beside a bot row: a long folder path, and a refusal from the bot's host in place.
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { stubBots } from '../../../component-fixtures/fixture-bots'
import { Button } from '@/components/ui/button'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import type { Bot } from '../../../../../shared/bot-types'
import { botDeleteAnchor, requestBotDelete } from './bot-delete-request'
import { BotDeletePopoverHost } from './BotDeletePopoverHost'

const bot: Bot = {
  id: 'test',
  name: 'Test bot',
  hostId: 'local',
  folder: 'test-bot',
  folderWorkspaceId: 'fw-test',
  agent: 'claude',
  avatar: null,
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: null,
  createdAt: 1,
  updatedAt: 1
}

const store = {
  folderWorkspaces: [
    makeFolderWorkspace({
      id: bot.folderWorkspaceId,
      projectGroupId: 'bots',
      name: bot.name,
      folderPath: '/Users/owner/Applications/a-long-folder-name/home/.orca/bots/test-bot'
    })
  ]
}

function Scene(): React.JSX.Element {
  return (
    <div style={{ height: 260 }}>
      <Button
        variant="ghost"
        className="w-40"
        onClick={({ currentTarget }) =>
          requestBotDelete({
            bots: [bot],
            anchor: botDeleteAnchor(currentTarget),
            opener: currentTarget,
            side: 'right'
          })
        }
      >
        {bot.name}
      </Button>
      <BotDeletePopoverHost />
    </div>
  )
}

async function buttonNamed(name: string): Promise<HTMLButtonElement | undefined> {
  for (let tries = 0; tries < 100; tries += 1) {
    const found = [...document.querySelectorAll('button')].find((each) => each.textContent === name)
    if (found) {
      return found
    }
    await new Promise((done) => setTimeout(done, 20))
  }
  return undefined
}

async function ask(): Promise<void> {
  ;(await buttonNamed(bot.name))?.click()
  await buttonNamed('Delete bot')
}

export const asking = defineFixture({
  width: 520,
  store,
  setup: () => stubBots([bot]),
  render: () => <Scene />,
  interact: ask
})

export const refused = defineFixture({
  width: 520,
  setup: () => stubBots([bot]),
  render: () => <Scene />,
  interact: async () => {
    await ask()
    ;(await buttonNamed('Delete bot'))?.click()
    for (let tries = 0; tries < 100 && !document.querySelector('[role="alert"]'); tries += 1) {
      await new Promise((done) => setTimeout(done, 20))
    }
  }
})
