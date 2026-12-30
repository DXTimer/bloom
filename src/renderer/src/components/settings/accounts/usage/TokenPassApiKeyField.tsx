import { Loader2, Lock, LockOpen } from 'lucide-react'
import { UnsealedCredentialNotice } from '@/components/provider-accounts/UnsealedCredentialNotice'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useRequiredField } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { SearchableSetting } from '../../section-layout/SearchableSetting'
import { TOKEN_PASS_ROW_SEARCH_KEYWORDS } from '../accounts-token-pass-search'
import type { useTokenPassCredentials } from './use-token-pass-credentials'
import {
  tokenPassKeyDescription,
  usageCredentialSealedElsewhere,
  usageCredentialUnreadableNotice,
  type UsageCredentialHost
} from './usage-credential-host'

export function TokenPassApiKeyField({
  host,
  hostNamed,
  credentials,
  credentialEditable,
  detailsUnavailable
}: {
  host: UsageCredentialHost
  hostNamed: boolean
  credentials: ReturnType<typeof useTokenPassCredentials>
  credentialEditable: boolean
  detailsUnavailable: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { status, apiKeyDraft, setApiKeyDraft, saved, credentialBusy, saveApiKey, clearApiKey } =
    credentials
  const apiKeyField = useRequiredField(apiKeyDraft)
  const apiKeyConfigured = status?.apiKeyConfigured === true
  const unreadableNotice = usageCredentialUnreadableNotice(
    host,
    status?.apiKeyUnreadable,
    t,
    hostNamed
  )
  const keyEditable =
    credentialEditable && !usageCredentialSealedElsewhere(host, status?.apiKeyUnreadable)

  return (
    <SearchableSetting
      title={t('auto.components.settings.DeepSeekAccountsSection.keyTitle', 'API key')}
      description={tokenPassKeyDescription(host, t, hostNamed)}
      keywords={TOKEN_PASS_ROW_SEARCH_KEYWORDS}
      className="space-y-2 py-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="token-pass-api-key">
            {t('auto.components.settings.DeepSeekAccountsSection.keyTitle', 'API key')}
          </Label>
          {!detailsUnavailable ? (
            <Badge variant={apiKeyConfigured ? 'secondary' : 'outline'}>
              {apiKeyConfigured ? <Lock className="size-3" /> : <LockOpen className="size-3" />}
              {apiKeyConfigured
                ? t('auto.components.settings.DeepSeekAccountsSection.saved', 'Saved')
                : t('auto.components.settings.DeepSeekAccountsSection.notSaved', 'Not saved')}
            </Badge>
          ) : null}
        </div>
      </div>
      <UnsealedCredentialNotice
        protection={status?.apiKeyProtection ?? null}
        credentialName="Vercel Token Pass"
      />
      {unreadableNotice ? (
        <p className="text-xs text-muted-foreground">{unreadableNotice}</p>
      ) : null}
      <div className="flex gap-2">
        <Input
          id="token-pass-api-key"
          type="password"
          disabled={credentialBusy || !keyEditable}
          {...apiKeyField.props}
          value={apiKeyDraft}
          onChange={(e) => {
            saved.clear()
            setApiKeyDraft(e.target.value)
          }}
          placeholder={t(
            'auto.components.settings.TokenPassAccountsSection.keyPlaceholder',
            'Paste your AI Gateway API key'
          )}
          spellCheck={false}
          className="flex-1"
        />
        <Button
          size="xs"
          onClick={() => {
            if (apiKeyField.validate()) {
              void saveApiKey()
            }
          }}
          disabled={credentialBusy || !keyEditable}
          className="shrink-0"
        >
          {credentialBusy ? <Loader2 className="size-3 animate-spin" /> : null}
          {apiKeyConfigured
            ? t('auto.components.settings.DeepSeekAccountsSection.replace', 'Replace')
            : t('auto.components.settings.DeepSeekAccountsSection.save', 'Save')}
        </Button>
        {apiKeyConfigured ? (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => void clearApiKey()}
            disabled={credentialBusy || !credentialEditable}
            className="shrink-0"
          >
            {t('auto.components.settings.DeepSeekAccountsSection.forgetKey', 'Forget key')}
          </Button>
        ) : null}
      </div>
      {apiKeyField.hint}
      {saved.statusRegion}
      <p className="text-xs text-muted-foreground">
        {t(
          'auto.components.settings.TokenPassAccountsSection.keyHelp',
          'Only used to read what is left in the pass. Create one in Vercel under AI Gateway, API Keys.'
        )}
      </p>
    </SearchableSetting>
  )
}
