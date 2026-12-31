import { AlarmClock, CircleAlert } from 'lucide-react'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ThreadMark } from './thread-mark'
import { threadMarkWords } from './thread-mark-words'

export function ThreadMarkGlyph({ mark }: { mark: ThreadMark }): React.JSX.Element | null {
  const t = useTranslate()
  if (mark === 'woke') {
    return (
      <AlarmClock
        role="img"
        aria-label={t('threads.snooze.wokeFrom', 'Woke from snooze')}
        className="size-3 text-foreground"
      />
    )
  }
  if (mark === 'unread') {
    return null
  }
  if (mark === 'failed' || mark === 'limited') {
    return (
      <span aria-label={threadMarkWords(mark, t)?.[0]}>
        <CircleAlert
          className={cn('size-3.5', mark === 'failed' ? 'text-destructive' : 'text-agent-question')}
        />
      </span>
    )
  }
  return <AgentStateDot state={mark} size="lg" unread={mark === 'done'} title={null} />
}
