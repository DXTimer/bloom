import { ExternalLink } from 'lucide-react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { normalizeUsagePercentageDisplay } from '../../../../../../shared/agent-usage/display/usage-percentage-display'
import {
  getProviderDisplayName,
  hasUsageData
} from '../../../../../../shared/agent-usage/display/usage-provider-windows'
import type { ProviderRateLimits } from '../../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import {
  getProviderUsageErrorMessage,
  isUsageStatusNotice
} from '../../../../../../shared/agent-usage/status-copy/usage-error-copy'
import { VercelIcon } from '../../../status-bar/accounts/provider-icons'
import { ProviderPanel } from '../../../status-bar/usage/provider-usage-panel'
import { AccountProvider } from '../account-provider'
import { ACCOUNTS_TOKEN_PASS_SECTION_ID } from '../accounts-token-pass-search'
import { TokenPassApiKeyField } from './TokenPassApiKeyField'
import { TokenPassStatusRow } from './TokenPassStatusRow'
import { tokenPassStatusCopy } from './token-pass-status-copy'
import { useTokenPassCredentials } from './use-token-pass-credentials'
import type { UsageCredentialHost } from './usage-credential-host'

const AI_GATEWAY_API_KEYS_URL =
  'https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys&title=AI+Gateway+API+Keys'

export function TokenPassAccountsSection({
  host,
  hostNamed,
  limits
}: {
  host: UsageCredentialHost
  /** False when host.label is the generic remote fallback, which cannot fill a {{host}} slot. */
  hostNamed: boolean
  limits: ProviderRateLimits | null
}): React.JSX.Element {
  const t = useTranslate()
  const display = normalizeUsagePercentageDisplay(useAppStoreKey('usagePercentageDisplay'))
  const credentials = useTokenPassCredentials(limits?.updatedAt, host.owner)
  const { status, access } = credentials
  const webClient = isWebClientLocation()
  const detailsUnavailable = webClient || status?.detailsUnavailable === true
  const configured = status?.apiKeyConfigured === true
  const notice =
    limits?.status === 'error'
      ? { text: getProviderUsageErrorMessage(limits, t), failed: !isUsageStatusNotice(limits) }
      : null
  const name = getProviderDisplayName('token-pass')

  return (
    <AccountProvider
      id={ACCOUNTS_TOKEN_PASS_SECTION_ID}
      usageOnly
      name={name}
      limits={limits}
      configured={configured}
      title={
        <span className="flex items-center gap-2">
          <VercelIcon size={16} />
          {name}
        </span>
      }
      description={t(
        'auto.components.settings.TokenPassAccountsSection.subtitle',
        'See what is left in your Vercel Token Pass, and when it resets.'
      )}
      action={
        <a
          href={AI_GATEWAY_API_KEYS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          {t('auto.components.settings.DeepSeekAccountsSection.consoleLink', 'Get API key')}
          <ExternalLink className="size-3" />
        </a>
      }
    >
      <TokenPassStatusRow
        copy={tokenPassStatusCopy({
          host,
          hostNamed,
          access,
          detailsUnavailable,
          apiKeyConfigured: configured,
          t
        })}
        configured={configured}
        notice={notice}
        canRefresh={host.label === null}
      />

      {webClient ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'auto.components.settings.TokenPassAccountsSection.hostOnly',
            'Change the Vercel API key in the desktop app on the computer running Orca.'
          )}
        </p>
      ) : null}

      <TokenPassApiKeyField
        host={host}
        hostNamed={hostNamed}
        credentials={credentials}
        credentialEditable={!webClient && access === 'ready'}
        detailsUnavailable={detailsUnavailable}
      />

      {limits && hasUsageData(limits) ? (
        <div className="py-3">
          {/* The status row above already names a failed refresh. */}
          <ProviderPanel p={{ ...limits, error: null }} embedded usagePercentageDisplay={display} />
        </div>
      ) : null}
    </AccountProvider>
  )
}
