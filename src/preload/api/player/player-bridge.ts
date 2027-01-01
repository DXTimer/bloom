import { ipcRenderer } from 'electron'
import type { PlayerOpen, PlayerPage, PlayerPress } from '#shared/player/player-types'
import type { PreloadApi } from '../../api-types'
import { subscribeToIpc } from '../subscribe-to-ipc'

export const playerApi = {
  open: (args: PlayerOpen): Promise<boolean> => ipcRenderer.invoke('player:open', args),
  press: (what: PlayerPress): Promise<void> => ipcRenderer.invoke('player:press', what),
  quiet: (quiet: boolean): Promise<void> => ipcRenderer.invoke('player:quiet', quiet),
  onPage: (listener: (page: PlayerPage | null) => void): (() => void) =>
    subscribeToIpc('player:page', (_event, page: PlayerPage | null) => listener(page)),
  onLink: (listener: (url: string) => void): (() => void) =>
    subscribeToIpc('player:link', (_event, url: string) => listener(url))
} satisfies PreloadApi['player']
