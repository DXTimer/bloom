import React, { useId } from 'react'
import { Activity, AlertTriangle } from 'lucide-react'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS } from '../../composition/status-bar-context-menu-policy'
import { ComputerVitalsReadout } from '../computer/ComputerVitalsReadout'

export function focusResourceManagerTrigger(): void {
  document.querySelector<HTMLElement>('[data-resource-manager-trigger]')?.focus()
}

type TriggerPointerProps = Pick<
  React.ComponentProps<'button'>,
  'onPointerEnter' | 'onPointerLeave' | 'onClick'
>

export function ResourceUsageStatusTrigger({
  daemonUnreachable,
  resourceManagerAriaLabel,
  spaceScanReady,
  commitToneClass,
  triggerSessionCount,
  orphanCount,
  otherMachineShown,
  pointerProps,
  onIntent
}: {
  daemonUnreachable: boolean
  resourceManagerAriaLabel: string
  spaceScanReady: boolean
  commitToneClass: string | null
  triggerSessionCount: number | null
  orphanCount: number
  otherMachineShown: boolean
  pointerProps: TriggerPointerProps
  /** Hover or focus: load the popover body before the click that opens it. */
  onIntent: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const descriptionId = useId()
  // The web client reads no computer of its own, so it keeps the terminal count.
  const showsComputer = !isPairedWebClientWindow()
  const terminalCount = (
    <>
      <Activity className={cn('size-3', commitToneClass)} />
      <span className="text-[11px] tabular-nums text-muted-foreground empty:hidden">
        {triggerSessionCount}
        {orphanCount > 0 && (
          <span className="ml-0.5 text-status-warning-text">({orphanCount})</span>
        )}
      </span>
    </>
  )
  return (
    <PopoverTrigger asChild>
      <button
        type="button"
        data-resource-manager-trigger=""
        {...STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS}
        {...pointerProps}
        // Why -mx-2: the icons beside it then stand as far off as CPU, RAM and Disk do from each other.
        className="relative -mx-2 inline-flex items-center gap-1.5 cursor-pointer rounded px-1 py-0.5 text-muted-foreground hover:bg-accent/70 data-[state=open]:bg-accent"
        onPointerEnter={(event) => {
          onIntent()
          pointerProps.onPointerEnter?.(event)
        }}
        onFocus={onIntent}
        aria-describedby={showsComputer ? descriptionId : undefined}
        aria-label={
          daemonUnreachable
            ? t(
                'auto.components.status.bar.ResourceUsageStatusSegment.59f178fe11',
                '{{value0}}, daemon unreachable',
                { value0: resourceManagerAriaLabel }
              )
            : resourceManagerAriaLabel
        }
      >
        {spaceScanReady ? (
          <span
            className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-primary"
            aria-hidden="true"
          />
        ) : null}
        {showsComputer ? (
          <ComputerVitalsReadout
            descriptionId={descriptionId}
            otherMachineShown={otherMachineShown}
            narrow={terminalCount}
          />
        ) : (
          terminalCount
        )}
        {daemonUnreachable && (
          <AlertTriangle
            className="size-3 text-status-warning"
            aria-label={t(
              'auto.components.status.bar.ResourceUsageStatusSegment.ca95d077db',
              'Daemon unreachable'
            )}
          />
        )}
      </button>
    </PopoverTrigger>
  )
}
