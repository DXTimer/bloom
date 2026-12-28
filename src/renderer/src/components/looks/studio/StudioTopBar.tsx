import type React from 'react'
import { ChevronDown, Columns2, Folder, Monitor, Plus, Search } from 'lucide-react'
import { RightSidebarToggle } from '@/app-shell/chrome/RightSidebarToggle'
import type { AppChromeLayout } from '@/app-shell/chrome/use-app-chrome-layout'
import { openWorkspaceCreationComposerWithTourHandoff } from '@/components/contextual-tours/workspace-creation-tour-handoff'
import { threadListTitle } from '@/components/sidebar/threads/unified/thread-list-title'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useTranslate } from '@/i18n/use-translate'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import { StudioDot } from './StudioDot'
import { useStudioComputers } from './studio-computers'
import { useFrontSession } from './use-front-session'

function ComputerMenu(): React.JSX.Element | null {
  const t = useTranslate()
  const { computers, showAll } = useStudioComputers()
  const shown = computers.find((computer) => computer.current) ?? computers[0]
  if (!shown) {
    return null
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="max-w-56 bg-transparent font-normal shadow-none dark:bg-transparent"
          aria-label={t('studio.computer', 'Computer: {{name}}, {{state}}', {
            name: shown.name,
            state: shown.state
          })}
        >
          <Monitor />
          <StudioDot tone={shown.tone} />
          <span className="truncate">{shown.name}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuItem onSelect={showAll}>
          {t('studio.showAllComputers', 'Show sessions from all computers')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {computers.map((computer) => (
          <DropdownMenuCheckboxItem
            key={computer.id}
            checked={computer.listed}
            onCheckedChange={computer.toggle}
            onSelect={(event) => event.preventDefault()}
          >
            <StudioDot tone={computer.tone} />
            <span className="min-w-0 flex-1 truncate">{computer.name}</span>
            <span className="text-xs text-muted-foreground">{computer.state}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Place(): React.JSX.Element | null {
  const t = useTranslate()
  const worktree = useActiveWorktree()
  const repo = useRepoById(worktree?.repoId ?? null)
  const session = useFrontSession()
  if (!worktree) {
    return null
  }
  const workspace = worktree.displayName?.trim() || worktree.branch
  const title = session ? threadListTitle(session.paneTitle, t) : ''
  const names = [repo?.displayName ?? workspace, title || (repo ? workspace : '')].filter(Boolean)
  return (
    <div className="flex min-w-0 items-center gap-2 border-l border-border pl-3 text-sm">
      <Folder className="size-4 shrink-0 text-(--studio-accent-ink)" aria-hidden />
      <span className="shrink-0">{names[0]}</span>
      {names[1] ? (
        <>
          <span className="text-muted-foreground" aria-hidden>
            /
          </span>
          <span className="truncate">{names[1]}</span>
        </>
      ) : null}
    </div>
  )
}

function splitRight(): void {
  const { activeWorktreeId, activeGroupIdByWorktree, createEmptySplitGroup } =
    useAppStore.getState()
  const groupId = activeWorktreeId ? activeGroupIdByWorktree[activeWorktreeId] : undefined
  if (activeWorktreeId && groupId) {
    createEmptySplitGroup(activeWorktreeId, groupId, 'right', { landing: true, activate: true })
  }
}

export default function StudioTopBar({
  layout,
  leftControls
}: {
  layout: AppChromeLayout
  leftControls: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const combo = useShortcutKeyComboDetails('worktree.palette')[0]
  return (
    <header
      data-studio-bar=""
      data-look-panel=""
      data-window-controls-inset=""
      className="flex shrink-0 select-none items-center gap-3 pr-[calc(6px+var(--window-controls-width,0px))]"
    >
      <div className="flex h-full shrink-0 items-center">{leftControls}</div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="h-5 w-1 rounded-full bg-primary" aria-hidden />
        <span data-studio-name="" className="text-2xl leading-none">
          {t('auto.App.5096cbbc86', 'Orca')}
        </span>
      </div>
      <ComputerMenu />
      <Place />
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="w-64 justify-start bg-transparent font-normal text-muted-foreground shadow-none dark:bg-transparent"
          onClick={() => appStoreActions.openModal('worktree-palette')}
        >
          <Search className="text-foreground" />
          <span className="min-w-0 flex-1 truncate text-left">
            {t('studio.search', 'Search sessions, bots and tabs')}
          </span>
          {combo ? <ShortcutKeyCombo {...combo} size="compact" /> : null}
        </Button>
        {layout.workspaceChromeActive ? (
          <Button
            variant="outline"
            size="sm"
            className="bg-transparent shadow-none dark:bg-transparent"
            onClick={splitRight}
          >
            <Columns2 />
            {t('studio.splitView', 'Split View')}
          </Button>
        ) : null}
        <Button size="sm" onClick={openWorkspaceCreationComposerWithTourHandoff}>
          <Plus />
          {t('studio.new', 'New')}
        </Button>
        {layout.showRightSidebarControls && !layout.rightSidebarOpen ? (
          <RightSidebarToggle />
        ) : null}
      </div>
    </header>
  )
}
