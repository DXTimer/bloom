import { createElement, useLayoutEffect, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  CircleStop,
  GitBranch,
  Layers,
  ListFilter,
  Loader2,
  MessageCircleQuestion,
  Moon,
  Plus,
  Server,
  ServerOff,
  Users
} from 'lucide-react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { getFolderIcons } from '@/components/bots/folders/BotFolderMenu'
import { BOT_CHAT_ICONS, botChatIconKind } from '@/components/bots/chats/BotChatOriginIcon'
import { GaugeMaxIcon } from '@/components/icons/GaugeMaxIcon'
import { getRepoLucideIcon } from '@/components/repo/repo-icon'

const ICONS: Record<string, ReactElement> = {
  activity: <Activity strokeWidth={2.4} />,
  alert: <AlertTriangle />,
  branch: <GitBranch />,
  check: <Check />,
  dashed: <CircleDashed />,
  down: <ChevronDown />,
  failed: <CircleAlert />,
  filter: <ListFilter />,
  group: <Users />,
  gauge: <GaugeMaxIcon strokeWidth={2.5} />,
  // As wide and as thin as the check at 12px, when drawn at 16.
  'fold-down': <ChevronDown strokeWidth={1.5} />,
  'fold-right': <ChevronRight strokeWidth={1.5} />,
  loader: <Loader2 />,
  moon: <Moon />,
  plus: <Plus />,
  question: <MessageCircleQuestion />,
  right: <ChevronRight />,
  server: <Server />,
  'server-off': <ServerOff />,
  stopped: <CircleStop />
}

function iconOf(name: string): ReactElement {
  const at = name.indexOf(':')
  const which = name.slice(at + 1)
  switch (name.slice(0, Math.max(0, at))) {
    case 'agent':
      return <AgentTypeIcon agentType={which} size={12} />
    case 'chat':
      return createElement(BOT_CHAT_ICONS[botChatIconKind({ origin: which })])
    case 'folder':
      return createElement(getFolderIcons().get(which) ?? Layers)
    case 'repo':
      return createElement(getRepoLucideIcon(which))
    default:
      return ICONS[name] ?? <Layers />
  }
}

/** An icon as markup, or where its picture is. */
export type IconDrawing = { svg: string } | { src: string }
const drawings = new Map<string, IconDrawing | null>()

function Drawn({ of, box, done }: { of: ReactElement; box: Element; done: () => void }) {
  useLayoutEffect(done, [box, done])
  return of
}

/** Orca's icons are React components: each is made once, beside the page, and kept as a drawing. */
export function iconDrawing(name: string, onReady: () => void): IconDrawing | null {
  const known = drawings.get(name)
  if (known !== undefined) {
    return known
  }
  drawings.set(name, null)
  const box = document.createElement('div')
  const root = createRoot(box)
  const done = (): void => {
    const drawn = box.querySelector('svg, img')
    const src = drawn?.getAttribute('src')
    if (drawn) {
      drawn.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      drawings.set(name, src ? { src } : { svg: drawn.outerHTML })
    }
    setTimeout(() => root.unmount())
    onReady()
  }
  root.render(<Drawn of={iconOf(name)} box={box} done={done} />)
  return null
}
