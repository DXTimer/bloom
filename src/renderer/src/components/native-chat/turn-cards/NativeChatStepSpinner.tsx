import { cn } from '@/lib/class-names'
import { SpinnerFrame } from '@/components/ui/LoadingSpinner'

/** The turning ring of what runs now; a whole, still ring under reduced motion. */
export function NativeChatStepSpinner({ className }: { className?: string }): React.JSX.Element {
  return (
    <SpinnerFrame className={cn('size-4', className)}>
      <span className="size-full rounded-full border-2 border-primary/25 border-t-primary motion-reduce:border-primary" />
    </SpinnerFrame>
  )
}
