import { threadAgentStateLabel } from '@/components/activity/threads/activity-thread-presentation'
import type { Translate } from '@/i18n/use-translate'
import type { BloodFeed } from './blood-feed'
import type { BloodControl } from './blood-paint'
import type { useBloodRows } from './use-blood-rows'
import type { useBloodSessions } from './use-blood-sessions'

/** Where the texts of the rows start, behind their signs. */
const SIGN_END = 40

export const bloodLineAt = (feed: BloodFeed, at: number) =>
  feed.bots.items.flatMap(({ lines }) => lines)[at]

export const isBloodBell = (feed: BloodFeed, { name, row }: BloodControl): boolean =>
  !row && name === feed.words.bell

/** The drawn rows and their signs in words: `nameOf` for a control, `tipAt` for what is under the pointer. */
export function bloodNames({
  feed,
  shown,
  sessions,
  bell,
  controls,
  t
}: {
  feed: BloodFeed
  shown: ReturnType<typeof useBloodRows>['shown']
  sessions: ReturnType<typeof useBloodSessions>
  bell: { summary: string }
  controls: readonly BloodControl[]
  t: Translate
}): {
  nameOf: (control: BloodControl) => string
  tipAt: (event: React.PointerEvent) => string
} {
  const needsYou = (count: string): string => count && `${feed.words.needsYou}: ${count}`
  /** A folded project's sign in words. */
  const headingState = (at: number): string => {
    const heading = feed.rows.find((each) => each.kind === 'heading' && each.at === at)
    return heading?.kind === 'heading' && heading.folded && heading.mark
      ? {
          working: t('dashboardPopout.bucket.working', 'Working'),
          needsYou: feed.words.needsYou,
          failed: feed.words.failed,
          done: feed.words.done
        }[heading.mark]
      : ''
  }
  const nameOf = ({ name, row: subject }: BloodControl): string => {
    if (!subject) {
      return name
    }
    if (subject.kind === 'bot') {
      const bot = feed.bots.items[subject.at]
      return bot
        ? [bot.name, bot.line, needsYou(bot.needs), bot.age].filter(Boolean).join(', ')
        : ''
    }
    if (subject.kind === 'line') {
      const line = bloodLineAt(feed, subject.at)
      return line
        ? [line.title, line.state, needsYou(line.needs), line.value].filter(Boolean).join(', ')
        : ''
    }
    if (subject.kind === 'session') {
      const session = feed.sessions.items[subject.at]
      return session
        ? [session.title, sessions.stateOf(subject.at), session.time].filter(Boolean).join(', ')
        : ''
    }
    if (subject.kind === 'project') {
      return [shown.feed.projects[subject.at]?.name, headingState(subject.at)]
        .filter(Boolean)
        .join(', ')
    }
    const row = shown.feed.threads[subject.at]
    const thread = shown.threads[subject.at]
    const state = row?.mark && thread ? threadAgentStateLabel(thread, t) : ''
    return row ? [row.title, state, row.workspace, row.time].filter(Boolean).join(', ') : ''
  }

  /** A sign in words, where no hover card says it. */
  const tipAt = ({ clientX, clientY, currentTarget }: React.PointerEvent): string => {
    const box = currentTarget.getBoundingClientRect()
    const [x, y] = [clientX - box.left, clientY - box.top]
    const inside = ({ rect: [left, top, width, height] }: BloodControl): boolean =>
      x >= left && x < left + width && y >= top && y < top + height
    if (controls.some((control) => isBloodBell(feed, control) && inside(control))) {
      return [feed.words.bell, bell.summary].filter(Boolean).join(' · ')
    }
    const row = controls.findLast((control) => control.row && inside(control))?.row
    if (row?.kind === 'session') {
      return x < SIGN_END && feed.sessions.items[row.at]?.mark ? sessions.stateOf(row.at) : ''
    }
    return row?.kind === 'project' ? headingState(row.at) : ''
  }
  return { nameOf, tipAt }
}
