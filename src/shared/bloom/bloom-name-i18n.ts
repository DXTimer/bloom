import type { i18n as I18nInstance } from 'i18next'
import { namesBloom } from './bloom-build'
import { ownText } from './bloom-name'

const named = (value: unknown): unknown => {
  if (typeof value === 'string') {
    return ownText(value)
  }
  return value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, named(each)]))
    : value
}

/** English texts that come as a catalog. The other languages get Bloom's name while building. */
export const namedCatalog = (catalog: Record<string, unknown>): Record<string, unknown> =>
  namesBloom
    ? Object.fromEntries(Object.entries(catalog).map(([key, each]) => [key, named(each)]))
    : catalog

/**
 * English texts stand in the code and reach i18next as default values, also from <Trans>. They get the name here,
 * before values are filled in: a project or a message of the person that says Orca stays as it is.
 */
export function installBloomName(i18n: I18nInstance): void {
  if (!namesBloom) {
    return
  }
  const translate = i18n.t
  const withNames = (...args: unknown[]): unknown =>
    Reflect.apply(
      translate,
      i18n,
      args.map((arg, position) => {
        if (position === 0) {
          return arg
        }
        if (typeof arg === 'string') {
          return ownText(arg)
        }
        return arg && typeof arg === 'object'
          ? Object.fromEntries(
              Object.entries(arg).map(([key, each]) => [
                key,
                key.startsWith('defaultValue') ? named(each) : each
              ])
            )
          : arg
      })
    )
  Reflect.set(i18n, 't', withNames)
}
