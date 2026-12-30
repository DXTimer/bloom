import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  clearTokenPassApiKeyCredential,
  getTokenPassCredentialsStatus,
  saveTokenPassApiKeyCredential
} from '../../token-pass/token-pass-credential-commands'
import type { RateLimitService } from '../../rate-limits/service/rate-limit-service'

export function registerTokenPassCredentialsHandlers(
  rateLimits: RateLimitService | null,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  ipc.handle('tokenPassCredentials:getStatus', () => getTokenPassCredentialsStatus())
  ipc.handle('tokenPassCredentials:saveApiKey', (_event, key: unknown) =>
    saveTokenPassApiKeyCredential(rateLimits, key)
  )
  ipc.handle('tokenPassCredentials:clearApiKey', () => clearTokenPassApiKeyCredential(rateLimits))
}
