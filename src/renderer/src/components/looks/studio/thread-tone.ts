import type { SidebarThread } from '@/components/sidebar/threads/thread-record'
import { threadMark, type ThreadMark } from '@/components/sidebar/threads/unified/thread-mark'
import type { StudioTone } from './StudioDot'

const TONES: Record<ThreadMark, StudioTone> = {
  working: 'waiting',
  monitoring: 'waiting',
  waiting: 'needs',
  blocked: 'needs',
  permission: 'needs',
  unconfirmed: 'needs',
  failed: 'failed',
  limited: 'failed',
  done: 'on',
  unread: 'on',
  interrupted: 'off',
  unverifiable: 'off',
  idle: 'off'
}
const ORDER: readonly StudioTone[] = ['needs', 'failed', 'waiting', 'on', 'off']

export function threadTone(thread: SidebarThread): StudioTone {
  const mark = threadMark(thread)
  return mark ? TONES[mark] : 'off'
}

/** Sessions that need someone come first, then failed, running and finished ones. */
export function byUrgency(a: SidebarThread, b: SidebarThread): number {
  return ORDER.indexOf(threadTone(a)) - ORDER.indexOf(threadTone(b))
}
