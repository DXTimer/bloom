import type { BloodWindowMenu, BloodWindowNews } from '#shared/blood-sidebar/blood-sidebar-window'

export type BloodSidebarApi = {
  /** False when this build has no sidebar program to start. */
  open: () => Promise<boolean>
  close: () => Promise<void>
  /** One line of JSON: a BloodFeed. */
  feed: (feed: string) => Promise<void>
  menu: (menu: BloodWindowMenu) => Promise<void>
  /** Brings the Orca window forward, for a question asked there. */
  reveal: () => Promise<void>
  onNews: (listener: (news: BloodWindowNews) => void) => () => void
}
