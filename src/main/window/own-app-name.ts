import { app } from 'electron'
import { translateMain } from '../i18n/main-i18n'
import { UPDATES_OFF } from '../updater/updates-off'

/** A private copy goes by a name of its own, in every language. Only for our own texts, not for a person's titles. */
export const ownAppName = (text: string): string =>
  UPDATES_OFF ? text.replace(/Orca|Bloom/, app.name) : text

export function ownWindowTitle(title: string | undefined): string {
  if (!title) {
    return ownAppName('Orca')
  }
  // The name goes in first: the person's title can hold the word Orca too.
  const place = '\u0000'
  const format = ownAppName(
    translateMain('menu.windowTitleFormat', '{{title}} — Orca', { title: place })
  )
  return format.replace(place, () => title)
}
