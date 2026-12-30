import { translate } from '@/i18n/i18n'
import { searchKeywords } from '../search/settings-search-keywords'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'

export const ACCOUNTS_TOKEN_PASS_SECTION_ID = 'accounts-token-pass'

export const getAccountsTokenPassSearchEntries = createLocalizedCatalog(() => [
  {
    targetSectionId: ACCOUNTS_TOKEN_PASS_SECTION_ID,
    title: translate(
      'auto.components.settings.appearance.search.tokenPassTitle',
      'Vercel Token Pass'
    ),
    description: translate(
      'auto.components.settings.TokenPassAccountsSection.subtitle',
      'See what is left in your Vercel Token Pass, and when it resets.'
    ),
    keywords: searchKeywords([
      ['auto.components.settings.accounts.search.tokenPass.kw.vercel', 'vercel'],
      ['auto.components.settings.accounts.search.tokenPass.kw.tokenPass', 'token pass'],
      ['auto.components.settings.accounts.search.tokenPass.kw.aiGateway', 'ai gateway'],
      ['auto.components.settings.accounts.search.deepseek.kw.balance', 'balance'],
      ['auto.components.settings.accounts.search.3a9b6d2c4e', 'api key'],
      ['auto.components.settings.accounts.search.86edc96bc9', 'status bar']
    ])
  }
])

export const TOKEN_PASS_ROW_SEARCH_KEYWORDS = [
  'vercel',
  'token pass',
  'ai gateway',
  'api key',
  'balance',
  'usage',
  'status bar'
]
