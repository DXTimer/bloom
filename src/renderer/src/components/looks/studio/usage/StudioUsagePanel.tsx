import { useId } from 'react'
import { ChevronDown, EyeOff, Gauge } from 'lucide-react'
import { USAGE_PANEL_OPEN_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { closestLimit, type AgentLimits } from '@/components/status-bar/usage/limits/usage-limits'
import { usePercentText } from '@/components/status-bar/usage/limits/use-percent-text'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useBodyDrawn } from '../use-body-drawn'
import { UsageBody } from './UsageBody'
import { useAgentLimits } from './use-agent-limits'

function ClosestLimit({ agents }: { agents: readonly AgentLimits[] }): React.JSX.Element | null {
  const t = useTranslate()
  const percentText = usePercentText()
  const closest = closestLimit(agents)
  if (!closest) {
    return null
  }
  const { agent, limit } = closest
  return (
    <span
      className={cn(
        'min-w-0 truncate text-xs font-normal tabular-nums',
        limit.high ? 'text-agent-question-text' : 'text-muted-foreground'
      )}
    >
      {t('studio.usage.closest', '{{agent}} {{percent}} {{period}}', {
        agent: agent.name,
        percent: percentText(limit.usedPercent),
        period: limit.period
      })}
      {agent.note ? `, ${agent.note}` : null}
      {limit.high ? (
        <span className="sr-only">, {t('studio.usage.nearlyUsedUp', 'nearly used up')}</span>
      ) : null}
    </span>
  )
}

/** The limits of the agents' plans, the chat in front and the computer, between Artifacts and Terminal. */
export default function StudioUsagePanel(): React.JSX.Element {
  const t = useTranslate()
  const contentId = useId()
  const folded = useAppStoreKey(
    'collapsedGroups',
    (groups) => !groups.has(USAGE_PANEL_OPEN_GROUP_KEY)
  )
  const drawn = useBodyDrawn(folded)
  const agents = useAgentLimits()
  return (
    <section
      data-look-panel=""
      data-studio-usage=""
      className={cn(
        'grid w-0 min-w-full overflow-hidden',
        folded ? 'grid-rows-[auto_0fr]' : 'grid-rows-[auto_minmax(0,1fr)]'
      )}
    >
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <h2 className="h-(--app-header-height) min-w-0 text-[13px] font-semibold">
            <button
              type="button"
              aria-expanded={!folded}
              aria-controls={contentId}
              className={cn(
                'flex size-full items-center gap-2 rounded-t-[inherit] border-b px-3 text-left outline-none transition-[border-color] duration-[260ms] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none',
                folded ? 'border-transparent' : 'border-border'
              )}
              onClick={() => appStoreActions.toggleCollapsedGroup(USAGE_PANEL_OPEN_GROUP_KEY)}
            >
              <Gauge className="size-4 shrink-0" aria-hidden />
              {t('studio.usage.title', 'Usage')}
              {folded ? <ClosestLimit agents={agents} /> : null}
              <ChevronDown
                aria-hidden
                className={cn(
                  'mr-0.5 ml-auto size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                  folded && '-rotate-90'
                )}
              />
            </button>
          </h2>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem
            onSelect={() => void appStoreActions.updateSettings({ showUsagePanel: false })}
          >
            <EyeOff />
            <span className="flex flex-col">
              {t('studio.usage.hide', 'Hide Usage')}
              <span className="text-xs text-muted-foreground">
                {t('studio.usage.hideNote', 'Show it again in Settings, under Appearance')}
              </span>
            </span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <div id={contentId} inert={folded} className="flex min-h-0 flex-col overflow-hidden">
        {drawn ? <UsageBody agents={agents} /> : null}
      </div>
    </section>
  )
}
