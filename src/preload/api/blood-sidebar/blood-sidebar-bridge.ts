import { ipcRenderer } from 'electron'
import type { BloodWindowMenu, BloodWindowNews } from '#shared/blood-sidebar/blood-sidebar-window'
import type { PreloadApi } from '../../api-types'
import { subscribeToIpc } from '../subscribe-to-ipc'

export const bloodSidebarApi = {
  open: (): Promise<boolean> => ipcRenderer.invoke('bloodSidebar:open'),
  close: (): Promise<void> => ipcRenderer.invoke('bloodSidebar:close'),
  feed: (feed: string): Promise<void> => ipcRenderer.invoke('bloodSidebar:feed', feed),
  menu: (menu: BloodWindowMenu): Promise<void> => ipcRenderer.invoke('bloodSidebar:menu', menu),
  reveal: (): Promise<void> => ipcRenderer.invoke('bloodSidebar:reveal'),
  onNews: (listener: (news: BloodWindowNews) => void): (() => void) =>
    subscribeToIpc('bloodSidebar:news', (_event, news: BloodWindowNews) => listener(news))
} satisfies PreloadApi['bloodSidebar']
