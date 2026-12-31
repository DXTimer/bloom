import { Check, CircleAlert } from 'lucide-react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import type { ActivityItemStatus } from './activity-bar-item-names'

/** The state of a tab's checks; its words are in the tab's name and tooltip. */
export function ActivityBarStatusSign({
  status
}: {
  status: ActivityItemStatus
}): React.JSX.Element {
  switch (status) {
    case 'success':
      return <Check className="size-2.5 text-muted-foreground" strokeWidth={3} aria-hidden />
    case 'failure':
      return <CircleAlert className="size-2.5 text-destructive" strokeWidth={2.5} aria-hidden />
    case 'pending':
      return <AgentWorkingSpinner size={8} />
    case 'neutral':
    case 'cancelled':
      return <span aria-hidden className="size-[7px] rounded-full bg-muted-foreground" />
  }
}
