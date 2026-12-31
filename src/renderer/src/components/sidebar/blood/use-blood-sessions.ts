import { useMemo } from 'react'
import { threadAgentStateLabel } from '@/components/activity/threads/activity-thread-presentation'
import { useRecentSessions } from '@/components/looks/studio/use-recent-sessions'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { appStoreActions } from '@/store/actions'
import { RECENT_SESSIONS_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { threadListTitle } from '../threads/unified/thread-list-title'
import type { UnifiedThreadActions } from '../threads/unified/unified-threads-store'
import { threadMark } from '../threads/unified/thread-mark'
import { feedMark, type FeedSessions } from './blood-feed'
import { BLOOD_TOLD, type BloodTold } from './blood-surface'

/** From blood/sidebar/sidebar.blood: a header, a row, and the room under the last one. */
const HEADER = 32
const ROW = 28
const END = 8

/** Recent sessions for Blood, which draws it between Bots and Projects. */
export function useBloodSessions(actions: UnifiedThreadActions): {
  feed: FeedSessions
  /** The room it takes; the low-window rule in studio.css adds it. */
  height: number
  /** What a row's sign means, in words. */
  stateOf: (at: number) => string
  /** Whether the click was for a session. */
  answer: (told: BloodTold) => boolean
} {
  const t = useTranslate()
  const locale = useIntlLocale()
  const { recent, frontKey, folded } = useRecentSessions()
  const now = useNowSnapshot(30_000, (time) => Math.floor(time / 60_000) * 60_000)
  const feed = useMemo(
    () => ({
      open: !folded,
      items: recent.map((thread) => ({
        title: threadListTitle(thread.paneTitle, t) || t('threads.newChat', 'New chat'),
        time: formatUiShortTimeAgo(thread.latestTimestamp, locale, now),
        mark: feedMark(threadMark(thread)),
        active: thread.paneKey === frontKey
      }))
    }),
    [recent, frontKey, folded, locale, now, t]
  )
  return {
    feed,
    height: recent.length === 0 ? 0 : HEADER + (folded ? 0 : recent.length * ROW + END),
    stateOf: (at) => (recent[at] ? threadAgentStateLabel(recent[at], t) : ''),
    answer: ({ what, at }) => {
      if (what === BLOOD_TOLD.toggleSessions) {
        appStoreActions.toggleCollapsedGroup(RECENT_SESSIONS_GROUP_KEY)
        return true
      }
      if (what === BLOOD_TOLD.openSession) {
        if (recent[at]) {
          actions.open(recent[at])
        }
        return true
      }
      return false
    }
  }
}
