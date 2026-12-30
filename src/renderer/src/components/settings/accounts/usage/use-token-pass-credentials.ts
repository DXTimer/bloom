import { useInlineSuccess } from '@/hooks/use-inline-success'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { displayIpcErrorMessage } from '@/runtime/errors/ipc-error'
import type { TokenPassCredentialsStatus } from '../../../../../../shared/agent-accounts/usage-credentials/token-pass-credentials-status'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  callTokenPassCredentials,
  UsageCredentialsHostOutdatedError
} from '@/runtime/provider-accounts/usage/runtime-usage-credentials-client'
import {
  usageCredentialAccessAfterError,
  type UsageCredentialAccess
} from './usage-credential-host'
import { appStoreActions } from '@/store/actions'

const LOCAL_OWNER: RuntimeClientTarget = { kind: 'local' }

type TokenPassCredentialUpdateOutcome =
  | { ok: true; status: TokenPassCredentialsStatus }
  | { ok: false; hostOnly: true }
  | { ok: false; hostOnly?: false; error: unknown }

async function executeTokenPassCredentialUpdate(
  owner: RuntimeClientTarget,
  action: 'save' | 'clear',
  apiKeyDraft: string
): Promise<TokenPassCredentialUpdateOutcome> {
  try {
    const next =
      action === 'save'
        ? await callTokenPassCredentials(owner, 'saveApiKey', apiKeyDraft.trim())
        : await callTokenPassCredentials(owner, 'clearApiKey')
    if (typeof next?.apiKeyConfigured !== 'boolean') {
      return { ok: false, hostOnly: true }
    }
    if (action === 'save' && !next.apiKeyConfigured) {
      return { ok: false, error: null }
    }
    return { ok: true, status: next }
  } catch (error) {
    return { ok: false, error }
  }
}

function tokenPassCredentialFailureDetail(
  outcome: Exclude<TokenPassCredentialUpdateOutcome, { ok: true }>,
  t: Translate
): string | undefined {
  // Why: a fulfilled but malformed status gets catalog copy. Thrown errors go through
  // displayIpcErrorMessage: plain messages are trimmed (empty ones become undefined); IPC-wrapped
  // ones lose the wrapper and class prefix and keep only their first line.
  if (outcome.hostOnly) {
    return t(
      'auto.components.settings.TokenPassAccountsSection.hostOnly',
      'Change the Vercel API key in the desktop app on the computer running Orca.'
    )
  }
  if (outcome.error == null) {
    return undefined
  }
  return outcome.error instanceof Error
    ? displayIpcErrorMessage(outcome.error.message, t)
    : String(outcome.error)
}

/** Key by owner so switching Vercel credential hosts resets drafts. */
export function useTokenPassCredentials(
  updatedAt: number | undefined,
  owner: RuntimeClientTarget = LOCAL_OWNER
) {
  const t = useTranslate()
  const saved = useInlineSuccess()
  const recordFeatureInteraction = appStoreActions.recordFeatureInteraction
  const [status, setStatus] = useState<TokenPassCredentialsStatus | null>(null)
  const [access, setAccess] = useState<UsageCredentialAccess>(
    owner.kind === 'local' ? 'ready' : 'checking'
  )
  const [apiKeyDraft, setApiKeyDraft] = useState('')
  const [credentialBusy, setCredentialBusy] = useState(false)
  const readGeneration = useRef(0)
  const mutationPending = useRef(false)

  const ownerEnvironmentId = owner.kind === 'environment' ? owner.environmentId : null

  useEffect(() => {
    if (mutationPending.current) {
      return
    }
    const request = ++readGeneration.current
    const readTarget: RuntimeClientTarget = ownerEnvironmentId
      ? { kind: 'environment', environmentId: ownerEnvironmentId }
      : LOCAL_OWNER
    void callTokenPassCredentials(readTarget, 'getStatus').then(
      (next) => {
        if (request === readGeneration.current) {
          setStatus(next)
          setAccess('ready')
        }
      },
      (error: unknown) => {
        if (request === readGeneration.current) {
          setStatus(null)
          // Local storage stays writable even when its status read fails.
          setAccess(ownerEnvironmentId ? usageCredentialAccessAfterError(error) : 'ready')
        }
      }
    )
    return () => {
      readGeneration.current += 1
    }
  }, [updatedAt, credentialBusy, ownerEnvironmentId])

  const updateCredential = async (action: 'save' | 'clear'): Promise<void> => {
    if (mutationPending.current) {
      return
    }
    readGeneration.current += 1
    mutationPending.current = true
    saved.clear()
    setCredentialBusy(true)
    const outcome = await executeTokenPassCredentialUpdate(owner, action, apiKeyDraft)
    mutationPending.current = false
    setCredentialBusy(false)
    if (outcome.ok) {
      setStatus(outcome.status)
      setApiKeyDraft('')
      recordFeatureInteraction('usage-tracking')
      if (action === 'save') {
        saved.confirm(
          t('auto.components.settings.TokenPassAccountsSection.keySaved', 'Vercel API key saved.')
        )
      }
      return
    }
    if (!outcome.hostOnly && outcome.error instanceof UsageCredentialsHostOutdatedError) {
      setAccess('outdated')
    }
    toast.error(
      t(
        'auto.components.settings.TokenPassAccountsSection.keySaveFailed',
        'Vercel API key update failed.'
      ),
      { description: tokenPassCredentialFailureDetail(outcome, t) }
    )
  }

  return {
    status,
    access,
    apiKeyDraft,
    saved,
    setApiKeyDraft,
    credentialBusy,
    saveApiKey: () => updateCredential('save'),
    clearApiKey: () => updateCredential('clear')
  }
}
