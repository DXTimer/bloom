export type SystemHourCycle = 'h12' | 'h23'

/** Whether the computer writes 15:05 or 3:05 PM. Its region decides unless its owner chose; the app's
 *  own locale does not know either. */
export function systemHourCycle(system: {
  force24?: boolean
  force12?: boolean
  /** As the system names it, such as `en-US@rg=nlzzzz`: English, with the formats of the Netherlands. */
  locale: string
  country?: string
}): SystemHourCycle {
  if (system.force24 || system.force12) {
    return system.force24 ? 'h23' : 'h12'
  }
  const own = /[@;-]rg[=-]([a-z]{2})zzzz/i.exec(system.locale)?.[1]
  const [language = 'en', ...rest] = system.locale.split('@')[0]!.split(/[-_]/)
  const region = own ?? rest.find((part) => /^[a-z]{2}$/i.test(part)) ?? system.country
  const locale = region ? `${language}-${region.toUpperCase()}` : language
  try {
    const { hourCycle } = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions()
    return hourCycle === 'h23' || hourCycle === 'h24' ? 'h23' : 'h12'
  } catch {
    return 'h12'
  }
}
