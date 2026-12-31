import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { orcaItself } from '../../src/shared/bloom/bloom-name'

type Catalog = { [key: string]: string | Catalog }

const LOCALES_DIR = resolve('src/renderer/src/i18n/locales')
const CATALOG = /[\\/]src[\\/]i18n[\\/]locales[\\/]([A-Za-z-]+)\.json$/

/** The locale a translated catalog is for; English is rewritten where the texts stand, in the code. */
export function catalogLocale(id: string): string | null {
  return CATALOG.exec(id.replace(/\?.*$/, ''))?.[1] ?? null
}

/** What names something of Orca itself, for the few texts that hold both; see bloom-name.ts for the English. */
const ACCOUNT_OR_SERVER: Record<string, string> = {
  de: 'Konto|Konten|Cloud|Relay|Server|Host|Client|CLI|Plugin|Skill|Anmeldung|Mobile',
  es: '',
  fr: '',
  ja: 'アカウント|クラウド|リレー|サーバー|ホスト|クライアント|プラグイン|スキル|サインイン',
  ko: '계정|클라우드|릴레이|서버|호스트|클라이언트|플러그인|스킬|로그인',
  pt: '',
  ru: '',
  tr: 'hesab|bulut|sunucu|ana makine|istemci|eklenti|becer|oturum',
  zh: '账号|账户|帐户|云|中继|服务器|主机|客户端|插件|技能|登录',
  'zh-Hant': '帳號|帳戶|雲端|中繼|伺服器|主機|用戶端|外掛|技能|登入'
}
const BEFORE =
  'cuentas?|servidor(?:es)?|cliente?s?|hosts?|plugins?|complementos?|habilidad(?:es)?|skills?|comptes?|serveurs?|clients?|hôtes?|contas?|Remotos?|remotos?|CLI|учётн\\S* запис\\S*|аккаунт\\S*|сервер\\S*|клиент\\S*|хост\\S*|плагин\\S*|навык\\S*'

function keptInTranslation(locale: string, text: string): Set<number> {
  const after = ACCOUNT_OR_SERVER[locale]
  const patterns = [
    ...(after ? [`Orca(?=['’]?\\p{L}{0,4}[ -]?(?:${after}))`] : []),
    `(?<=(?:${BEFORE}) (?:(?:de|d['’]|do|da) ?)?)Orca`,
    'Orca(?= (?:Cloud|Relay|CLI|Mobile|Server))'
  ]
  return new Set(
    [...text.matchAll(new RegExp(patterns.join('|'), 'giu'))].map((each) => each.index)
  )
}

/** Bloom ends in a consonant and Orca in a vowel, which some languages show in the words around a name. */
const GRAMMAR: Record<string, readonly (readonly [RegExp, string])[]> = {
  de: [[/⟦Bloom⟧s(?!\p{L})/gu, 'Blooms']],
  fr: [
    [/\b([Dd])['’]⟦Bloom⟧/g, '$1e Bloom'],
    [/\b([Qq]u|[Ll]orsqu|[Jj]usqu|[Pp]uisqu)['’]⟦Bloom⟧/g, '$1e Bloom'],
    [/\b[Ll]['’]⟦Bloom⟧/g, 'Bloom']
  ],
  ko: [
    [/⟦Bloom⟧가(?!\p{L})/gu, 'Bloom이'],
    [/⟦Bloom⟧는(?!\p{L})/gu, 'Bloom은'],
    [/⟦Bloom⟧를(?!\p{L})/gu, 'Bloom을'],
    [/⟦Bloom⟧와(?!\p{L})/gu, 'Bloom과'],
    [/⟦Bloom⟧로(?!\p{L})/gu, 'Bloom으로']
  ],
  tr: [
    [/⟦Bloom⟧(['’])n[ıi]n(?!\p{L})/gu, 'Bloom$1un'],
    [/⟦Bloom⟧(['’])y[ıi](?!\p{L})/gu, 'Bloom$1u'],
    [/⟦Bloom⟧(['’])y([ae])(?!\p{L})/gu, 'Bloom$1a'],
    [/⟦Bloom⟧(['’])yla(?!\p{L})/gu, 'Bloom$1la']
  ]
}

const COUNT = /\bOrca\b/g
const count = (text: string): number => text.match(COUNT)?.length ?? 0
const sentences = (text: string): string[] =>
  text.split(/(?<=[.!?…](?:["'”’»)])*)\s+|(?<=[。！？])/)
const places = (text: string): number[] => [...text.matchAll(/Orca/g)].map(({ index }) => index)

/** Where a translation keeps Orca: as in the English, sentence by sentence, then name by name. */
function keptPlaces(locale: string, english: string, text: string): Set<number> {
  const all = places(text)
  const kept = orcaItself(english)
  if (kept.size === 0 || all.length === 0) {
    return new Set()
  }
  if (kept.size === count(english)) {
    return new Set(all)
  }
  const [theirs, ours] = [sentences(english), sentences(text)]
  if (theirs.length === ours.length && theirs.length > 1) {
    let at = 0
    return new Set(
      ours.flatMap((sentence, i) => {
        const start = text.indexOf(sentence, at)
        at = start + sentence.length
        return [...keptPlaces(locale, theirs[i], sentence)].map((place) => start + place)
      })
    )
  }
  const named = keptInTranslation(locale, text)
  if (named.size !== kept.size && all.length === count(english)) {
    const order = [...english.matchAll(COUNT)].map(({ index }) => kept.has(index))
    return new Set(all.filter((_, i) => order[i]))
  }
  return named
}

/** One translated text. The English of the same key says what Orca means in it. */
export function translatedBloomName(
  locale: string,
  english: string | undefined,
  text: string
): string {
  if (!text.includes('Orca')) {
    return text
  }
  const kept =
    english !== undefined && count(english) > 0
      ? keptPlaces(locale, english, text)
      : keptInTranslation(locale, text)
  let result = text.replace(/Orca/g, (name, at: number) => (kept.has(at) ? name : '⟦Bloom⟧'))
  for (const [pattern, words] of GRAMMAR[locale] ?? []) {
    result = result.replace(pattern, words)
  }
  return result.replaceAll('⟦Bloom⟧', 'Bloom')
}

function rewrite(locale: string, english: Catalog, catalog: Catalog): Catalog {
  return Object.fromEntries(
    Object.entries(catalog).map(([key, value]) => {
      const source = english[key] ?? english[key.replace(/_(?:zero|two|few|many)$/, '_other')]
      return typeof value === 'string'
        ? [key, translatedBloomName(locale, typeof source === 'string' ? source : undefined, value)]
        : [key, rewrite(locale, typeof source === 'object' ? source : {}, value)]
    })
  )
}

/** A whole translated catalog, as it goes into the app. */
export function withBloomNames(locale: string, catalog: Catalog): Catalog {
  const english: Catalog = JSON.parse(readFileSync(resolve(LOCALES_DIR, 'en.json'), 'utf8'))
  return locale === 'en' ? catalog : rewrite(locale, english, catalog)
}

/** Gives the translated catalogs Bloom's name: as modules in the main process, as files for the window. */
export function createBloomNameCatalogsPlugin(): Plugin {
  return {
    name: 'bloom-name-catalogs',
    enforce: 'pre',
    transform(code, id) {
      const locale = catalogLocale(id)
      if (!locale || !code.trimStart().startsWith('{')) {
        return null
      }
      return { code: JSON.stringify(withBloomNames(locale, JSON.parse(code))), map: null }
    },
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== 'asset' || !fileName.endsWith('.json')) {
          continue
        }
        const locale = output.originalFileNames
          .map((name) => catalogLocale(`/${name}`))
          .find(Boolean)
        if (locale) {
          const text = Buffer.from(output.source).toString('utf8')
          output.source = JSON.stringify(withBloomNames(locale, JSON.parse(text)))
        }
      }
    }
  }
}
