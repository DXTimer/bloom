import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import type { TokenPassCredentialsStatus } from '#shared/agent-accounts/usage-credentials/token-pass-credentials-status'

export const tokenPassCredentialsApi = {
  getStatus: (): Promise<TokenPassCredentialsStatus> =>
    ipcRenderer.invoke('tokenPassCredentials:getStatus'),
  saveApiKey: (key: string): Promise<TokenPassCredentialsStatus> =>
    ipcRenderer.invoke('tokenPassCredentials:saveApiKey', key),
  clearApiKey: (): Promise<TokenPassCredentialsStatus> =>
    ipcRenderer.invoke('tokenPassCredentials:clearApiKey')
} satisfies PreloadApi['tokenPassCredentials']
