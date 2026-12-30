import { createEncryptedApiKeyFileStore } from '../credentials/encrypted-api-key-file-store'

const tokenPassApiKeyStore = createEncryptedApiKeyFileStore({
  fileName: 'vercel-ai-gateway-api-key.enc',
  envelopePrefix: 'orca-vercel-ai-gateway-api-key:v1:',
  providerLabel: 'Vercel AI Gateway',
  logScope: 'token-pass'
})

export function tokenPassApiKeyEnvelopeFile() {
  return tokenPassApiKeyStore.envelopeFile()
}

export function hasTokenPassApiKey(): Promise<boolean> {
  return tokenPassApiKeyStore.has()
}

export function getTokenPassApiKeyProtection() {
  return tokenPassApiKeyStore.protection()
}

export async function saveTokenPassApiKey(key: string): Promise<void> {
  const trimmed = key.trim()
  if (!trimmed) {
    throw new Error('Vercel AI Gateway API key is required')
  }
  if (/[\r\n]/.test(trimmed)) {
    throw new Error('Vercel AI Gateway API key must be a single line')
  }
  await tokenPassApiKeyStore.save(trimmed)
}

export function readTokenPassApiKey(): Promise<string | null> {
  return tokenPassApiKeyStore.read()
}

export function clearTokenPassApiKey(): Promise<void> {
  return tokenPassApiKeyStore.clear()
}
