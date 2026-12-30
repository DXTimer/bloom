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

export function threadTone(thread: SidebarThread): StudioTone {
  const mark = threadMark(thread)
  return mark ? TONES[mark] : 'off'
}
