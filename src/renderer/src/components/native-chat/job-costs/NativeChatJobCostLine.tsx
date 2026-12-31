import { useId } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import type { JobCost } from '#shared/job-costs/job-cost'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  agentCountWords,
  jobCostAgentDetail,
  jobCostAgentName,
  jobCostAgentWords,
  jobCostNotes,
  jobCostWords,
  workedTimeWords
} from '../../job-costs/job-cost-words'
import { useNativeChatDisclosure } from '../messages/disclosure/native-chat-disclosure-store'
import { NATIVE_CHAT_CARD_CLASS } from '../turn-cards/native-chat-card-class'

/** What a finished job used, on one line under its last answer; opens per agent. */
export function NativeChatJobCostLine({
  job,
  stopped = false
}: {
  job: JobCost
  /** Its last turn was cut off, so it is not "done". */
  stopped?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const contentId = useId()
  const { open, setOpen } = useNativeChatDisclosure(`job-cost:${job.jobId}`, false)
  const known = job.amounts.length > 0
  return (
    <div data-native-chat-job-cost="" className={cn(NATIVE_CHAT_CARD_CLASS, 'text-xs')}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(!open)}
        className="flex w-full min-w-0 items-center gap-2 rounded-xl px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
          <span className="flex items-center gap-1.5 text-foreground">
            {stopped ? null : (
              <Check aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            {stopped ? t('jobCosts.stopped', 'Stopped') : t('jobCosts.done', 'Done')}
          </span>
          <span className="text-muted-foreground">
            {agentCountWords(job.agentCount, t)}, {workedTimeWords(job.workedMs, t)}
          </span>
          <span
            className={cn(
              'ml-auto text-right [overflow-wrap:anywhere]',
              known ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            {jobCostWords(job, t)}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            'size-3 shrink-0 text-muted-foreground transition-transform duration-[260ms] ease-out motion-reduce:transition-none',
            !open && '-rotate-90'
          )}
        />
      </button>
      <div
        id={contentId}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows] duration-[260ms] ease-out motion-reduce:transition-none',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <ul>
            {job.agents.map((agent) => (
              <li
                key={agent.key}
                className="flex min-w-0 items-baseline gap-3 border-t border-border px-3 py-2"
              >
                <span className="flex min-w-0 flex-1 flex-wrap gap-x-3">
                  <span className="min-w-24 text-foreground [overflow-wrap:anywhere]">
                    {jobCostAgentName(agent, t)}
                  </span>
                  <span className="min-w-0 flex-1 basis-40 text-muted-foreground [overflow-wrap:anywhere]">
                    {jobCostAgentDetail(agent, t)}
                  </span>
                </span>
                <span
                  className={cn(
                    'max-w-1/2 shrink-0 text-right tabular-nums',
                    agent.amounts.length > 0 ? 'text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {jobCostAgentWords(agent, job, t)}
                </span>
              </li>
            ))}
          </ul>
          <p className="border-t border-border px-3 py-2 text-muted-foreground">
            {jobCostNotes(job, t)}
          </p>
        </div>
      </div>
    </div>
  )
}
