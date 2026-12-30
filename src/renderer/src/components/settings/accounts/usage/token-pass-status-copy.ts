import type { Translate } from '@/i18n/use-translate'
import {
  usageCredentialAccessNotice,
  type UsageCredentialAccess,
  type UsageCredentialHost
} from './usage-credential-host'

export type TokenPassStatusCopy = { title?: string; help?: string }

export function tokenPassStatusCopy({
  host,
  hostNamed,
  access,
  detailsUnavailable,
  apiKeyConfigured,
  t
}: {
  host: UsageCredentialHost
  hostNamed: boolean
  access: UsageCredentialAccess
  detailsUnavailable: boolean
  apiKeyConfigured: boolean
  t: Translate
}): TokenPassStatusCopy {
  const accessNotice = usageCredentialAccessNotice(host, access, t, hostNamed)
  if (accessNotice) {
    return { title: accessNotice }
  }
  if (detailsUnavailable) {
    return {
      help: t(
        'auto.components.settings.TokenPassAccountsSection.detailsUnavailable',
        'Vercel API key details are only readable on the computer running Orca.'
      )
    }
  }
  if (!apiKeyConfigured) {
    return {
      title: t(
        'auto.components.settings.TokenPassAccountsSection.notConfigured',
        'No Vercel API key linked'
      ),
      help: t(
        'auto.components.settings.TokenPassAccountsSection.notConfiguredHelp',
        'Save an AI Gateway API key below to see your Token Pass.'
      )
    }
  }
  return {
    title: t('auto.components.settings.DeepSeekAccountsSection.keyStored', 'API key saved'),
    help:
      host.label === null
        ? t(
            'auto.components.settings.TokenPassAccountsSection.keyStoredHelp',
            'Stored locally and sent only to ai-gateway.vercel.sh.'
          )
        : !hostNamed
          ? t(
              'auto.components.settings.TokenPassAccountsSection.keyStoredOnHostHelpNoName',
              'Stored on the remote server and sent from there only to ai-gateway.vercel.sh.'
            )
          : t(
              'auto.components.settings.TokenPassAccountsSection.keyStoredOnHostHelp',
              'Stored on {{host}} and sent from there only to ai-gateway.vercel.sh.',
              { host: host.label }
            )
  }
}
