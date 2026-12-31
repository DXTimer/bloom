import type { ReactNode } from 'react'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { useShownNativeChatContextUsage } from '@/components/native-chat/usage/native-chat-context-usage-view'
import { computerVitalReadings } from '@/components/status-bar/resources/computer/computer-vital-readings'
import { useComputerVitals } from '@/components/status-bar/resources/computer/use-computer-vitals'
import { ProviderIcon } from '@/components/status-bar/usage/provider-usage-labels'
import { useTranslate } from '@/i18n/use-translate'
import { contextUsageRingReadout } from '#shared/native-chat/native-chat-context-usage-summary'
import { useFrontChat } from '../artifacts/use-front-chat'
import { UsageRow } from './UsageRow'
import { usePercentText } from './use-percent-text'
import type { AgentLimits } from './usage-limits'

function Part({ title, children }: { title?: ReactNode; children: ReactNode }): React.JSX.Element {
  return (
    <section className="border-t border-border py-2.5 first:border-t-0 first:pt-0 last:pb-0">
      {title ? (
        <h3 className="mb-1 flex min-w-0 items-center gap-1.5 leading-5 font-semibold">{title}</h3>
      ) : null}
      {children}
    </section>
  )
}

function AgentPart({ agent }: { agent: AgentLimits }): React.JSX.Element {
  const percentText = usePercentText()
  return (
    <Part
      title={
        <>
          <span className="flex shrink-0" aria-hidden>
            <ProviderIcon provider={agent.provider} size={14} />
          </span>
          <span className="shrink-0">{agent.name}</span>
          <span className="ml-auto min-w-0 truncate text-xs font-normal text-muted-foreground">
            {agent.note}
          </span>
        </>
      }
    >
      {agent.limits.map((limit) => (
        <UsageRow
          key={limit.id}
          label={limit.label}
          remark={limit.reset}
          value={limit.usedPercent === null ? null : percentText(limit.usedPercent)}
          usedPercent={limit.usedPercent}
          high={limit.high}
          passedPercent={limit.passedPercent}
        />
      ))}
    </Part>
  )
}

function ChatPart(): React.JSX.Element | null {
  const t = useTranslate()
  const usage = useShownNativeChatContextUsage(useFrontChat()?.sessionId)
  if (!usage) {
    return null
  }
  const { filled, critical, tokens } = contextUsageRingReadout(usage)
  return (
    <Part>
      <UsageRow
        label={t('studio.usage.thisChat', 'This chat')}
        value={
          tokens
            ? t('resourceManager.computer.ramOfTotal', '{{used}} of {{total}}', {
                used: tokens.used,
                total: tokens.window
              })
            : `${Math.round(filled)}%`
        }
        usedPercent={filled}
        high={critical}
      />
    </Part>
  )
}

/** Like the status bar, always the computer the app runs on, also while a session runs elsewhere. */
function ComputerPart(): React.JSX.Element {
  const t = useTranslate()
  const vitals = useComputerVitals()
  return (
    <Part
      title={
        navigator.userAgent.includes('Mac')
          ? t('studio.usage.thisMac', 'This Mac')
          : t('resourceManager.computer.title', 'This computer')
      }
    >
      {computerVitalReadings(vitals, t).map((reading) => (
        <UsageRow
          key={reading.id}
          label={reading.label}
          value={reading.detail}
          usedPercent={reading.percent}
          high={reading.high}
        />
      ))}
    </Part>
  )
}

export function UsageBody({ agents }: { agents: readonly AgentLimits[] }): React.JSX.Element {
  return (
    <div className="min-h-0 overflow-x-hidden overflow-y-auto py-3 pr-2 pl-4 text-[13px] select-none bot-sidebar-scrollbar">
      {agents.map((agent) => (
        <AgentPart key={agent.provider} agent={agent} />
      ))}
      <ChatPart />
      {isPairedWebClientWindow() ? null : <ComputerPart />}
    </div>
  )
}
