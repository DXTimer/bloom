import { cn } from '@/lib/class-names'

export type StudioTone = keyof typeof TONES
const TONES = {
  on: 'bg-agent-done',
  waiting: 'bg-agent-working',
  needs: 'bg-agent-question',
  failed: 'bg-destructive',
  off: 'bg-muted-foreground/60'
} as const

/** A state in one dot; the words stand beside it or in its title. */
export function StudioDot({
  tone,
  label
}: {
  tone: StudioTone
  label?: string
}): React.JSX.Element {
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={label}
      className={cn('size-2 shrink-0 rounded-full', TONES[tone])}
    />
  )
}
