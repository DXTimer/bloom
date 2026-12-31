import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** An icon button like those in the panel's header. Off, it can still be reached, to say why. */
export function ArtifactAction({
  icon,
  name,
  off = false,
  reason,
  onPress
}: {
  icon: ReactNode
  name: string
  off?: boolean
  reason?: string
  onPress: () => void
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={name}
          aria-disabled={off || undefined}
          onClick={off ? undefined : onPress}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {reason ?? name}
      </TooltipContent>
    </Tooltip>
  )
}
