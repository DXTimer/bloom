import { app } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { BloodWindow, bloodWindowAvailable } from '../blood-sidebar/blood-window'
import { mainWindow } from '../window/app-window-registry'
import { sendToMainWindow } from '../window/app-window-routing'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import { isFullTrustUIRenderer } from './ui'

const Menu = lazyZodSchema(() =>
  z.object({
    x: z.number(),
    y: z.number(),
    items: z.array(
      z.object({
        label: z.string().optional(),
        line: z.boolean().optional(),
        checked: z.boolean().optional(),
        danger: z.boolean().optional(),
        off: z.boolean().optional(),
        more: z.boolean().optional()
      })
    )
  })
)
const Feed = lazyZodSchema(() =>
  z
    .string()
    .max(16_000_000)
    .regex(/^\{"kind":"feed",[^\n]*\}$/)
)

export function registerBloodSidebarHandlers(ipc: IpcHandleRegistrar): void {
  const blood = new BloodWindow((news) => sendToMainWindow('bloodSidebar:news', news))
  app.on('will-quit', () => blood.close())
  ipc.handle('bloodSidebar:open', (event): boolean => {
    const orca = mainWindow()
    if (!orca || !isFullTrustUIRenderer(event.sender) || !bloodWindowAvailable()) {
      return false
    }
    blood.open(orca)
    return true
  })
  ipc.handle('bloodSidebar:close', (event): void => {
    if (isFullTrustUIRenderer(event.sender)) {
      blood.close()
    }
  })
  ipc.handle('bloodSidebar:feed', (event, feed: unknown): void => {
    if (isFullTrustUIRenderer(event.sender)) {
      blood.feed(Feed.parse(feed))
    }
  })
  ipc.handle('bloodSidebar:reveal', (event): void => {
    const orca = mainWindow()
    if (orca && isFullTrustUIRenderer(event.sender)) {
      blood.reveal(orca)
    }
  })
  ipc.handle('bloodSidebar:menu', (event, menu: unknown): void => {
    if (isFullTrustUIRenderer(event.sender)) {
      blood.menu(Menu.parse(menu))
    }
  })
}
