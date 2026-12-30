/** Share host-local Vercel AI Gateway key ownership across IPC/RPC so paired clients save where usage polling runs; remain Electron-free. */
import {
  clearTokenPassApiKey,
  tokenPassApiKeyEnvelopeFile,
  getTokenPassApiKeyProtection,
  hasTokenPassApiKey,
  saveTokenPassApiKey
} from './token-pass-api-key-store'
import {
  refuseCredentialSealedElsewhere,
  savedCredentialUnreadable
} from '../credentials/saved-credential-readability'
import { refreshAfterCredentialChange } from '../rate-limits/service/credential-change-rate-limit-refresh'
import type { RateLimitService } from '../rate-limits/service/rate-limit-service'
import type { TokenPassCredentialsStatus } from '../../shared/agent-accounts/usage-credentials/token-pass-credentials-status'

type UsageRefresher = Pick<RateLimitService, 'refresh' | 'invalidateTokenPassCredentialState'>

export async function getTokenPassCredentialsStatus(): Promise<TokenPassCredentialsStatus> {
  const apiKeyConfigured = await hasTokenPassApiKey()
  return {
    apiKeyConfigured,
    apiKeyProtection: await getTokenPassApiKeyProtection(),
    apiKeyUnreadable: apiKeyConfigured ? await apiKeyUnreadable() : undefined
  }
}

async function apiKeyUnreadable(): Promise<ReturnType<typeof savedCredentialUnreadable>> {
  return savedCredentialUnreadable(tokenPassApiKeyEnvelopeFile())
}

/** Reject save when this host cannot open the existing seal; forgetting remains allowed. */
export async function assertTokenPassApiKeyOpensHere(): Promise<void> {
  if ((await apiKeyUnreadable()) === 'sealed-elsewhere') {
    refuseCredentialSealedElsewhere('Vercel AI Gateway API key')
  }
}

function refreshAfterChange(rateLimits: UsageRefresher | null, action: 'save' | 'clear'): void {
  refreshAfterCredentialChange(
    rateLimits,
    (service) => service.invalidateTokenPassCredentialState(),
    `[token-pass] failed to trigger rate-limit refresh after ${action}:`
  )
}

export async function saveTokenPassApiKeyCredential(
  rateLimits: UsageRefresher | null,
  key: unknown
): Promise<TokenPassCredentialsStatus> {
  if (typeof key !== 'string') {
    throw new Error('Vercel AI Gateway API key must be a string')
  }
  await saveTokenPassApiKey(key)
  refreshAfterChange(rateLimits, 'save')
  return getTokenPassCredentialsStatus()
}

export async function clearTokenPassApiKeyCredential(
  rateLimits: UsageRefresher | null
): Promise<TokenPassCredentialsStatus> {
  await clearTokenPassApiKey()
  refreshAfterChange(rateLimits, 'clear')
  return getTokenPassCredentialsStatus()
}
