import { cn } from '@/lib/class-names'

/** Always right before the words that say what it means. */
export function LiveBrowserDot({ live }: { live: boolean }): React.JSX.Element {
  return (
    <span
      aria-hidden
      className={cn('size-1.75 shrink-0 rounded-full', live ? 'bg-primary' : 'bg-muted-foreground')}
    />
  )
}
