import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { openInPlayer, pressPlayer, quietPlayer } from '../player/player-guest'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import { isFullTrustUIRenderer } from './ui'

const Open = lazyZodSchema(() =>
  z.object({ url: z.string().max(4096), at: z.number().nonnegative().optional() })
)
const Press = lazyZodSchema(() => z.enum(['play', 'pause', 'next']))

export function registerPlayerHandlers(ipc: IpcHandleRegistrar): void {
  ipc.handle('player:open', (event, args: unknown): Promise<boolean> | boolean =>
    isFullTrustUIRenderer(event.sender) ? openInPlayer(Open.parse(args)) : false
  )
  ipc.handle('player:press', (event, what: unknown): void => {
    if (isFullTrustUIRenderer(event.sender)) {
      pressPlayer(Press.parse(what))
    }
  })
  ipc.handle('player:quiet', (event, quiet: unknown): void => {
    if (isFullTrustUIRenderer(event.sender)) {
      quietPlayer(quiet === true)
    }
  })
}
