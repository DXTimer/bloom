import { namesBloom } from './bloom-build'

/**
 * Bloom is a changed copy of Orca, and its texts come from Orca. Where they name this app, they say Bloom; where they
 * name something of Orca itself, they stay: the account and cloud, the server on another computer, the app for the
 * phone, the command `orca` with its skills and plugins, another Orca, the company and its project.
 */
const NAMES_ORCA_ITSELF = new RegExp(
  [
    // What follows says it is a thing of Orca.
    `\\bOrca(?=(?:['’]s)?(?: (?:SSH|remote|headless|official))?[ -](?:accounts?|cloud|relay|servers?|hosts?|clients?|mobile|cli|commands?|team|company|docs?|documentation|session id|sign-ins?|logins?|github app|repository|repo|plugins?|marketplace|catalog|connectors?|release build|runtime)\\b)`,
    `\\bOrca(?= (?:cli |computer use |orchestration |linear |agent )?skills?\\b)`,
    // On another computer.
    `\\bOrca(?=(?:['’]s)? (?:[a-z]+ )?(?:is |isn['’]t |was |runs |already runs |installed |running )?(?:set up |reachable )?(?:on|for) (?:\\{\\{(?:host|machine|server|label|name|value0)\\}\\}|the (?:other |remote |ssh )?(?:host|server|vm)|th(?:is|at) (?:host|server|vm|wsl host|ssh host|device|phone)|another (?:computer|host|machine)|your (?:ssh hosts?|phone|computer)|(?:an|the) (?:empty )?(?:ssh )?host))`,
    `\\b(?<=[Uu]pdate )Orca(?= on (?!this (?:computer|machine|device|mac)|both ))`,
    `\\b(?<=\\{\\{host\\}\\} needs an )Orca(?= update)`,
    `\\bOrca(?= in (?:this WSL host|\\{\\{distro\\}\\}|this distro))`,
    `\\b(?<=(?:another|other|newer|older|different|previous|this server['’]s|the host['’]s|older versions? of|previous versions? of|another version of) )Orca\\b(?! (?:surface|window|instance|tab)\\b)`,
    // The account of the person, and the app for the phone.
    `\\b(?<=[Ss]ign(?:ed|ing|s)? (?:(?:this \\w+|\\{\\{host\\}\\}) )?(?:in|out|back in)(?: again)? (?:to|of|with) )Orca\\b`,
    `\\bOrca(?= (?:app )?(?:for (?:iOS|iPhone|Android|mobile)|on (?:the App Store|Google Play|(?:your|the) (?:phone|iPhone|iPad))))`,
    `\\bOrca(?= app on (?:this|that|your|the) (?:phone|device|iPhone))`,
    // The bot and the app of Orca in other services.
    `\\bOrca(?=(?: app| bot)? (?:stays |is |was )?(?:in|from|to|on) (?:Slack|Discord|Telegram|Lark|Feishu|GitHub|Linear|Teams)\\b)`,
    `@Orca\\b`,
    `\\b(?<=the )Orca(?= app (?:only|stays))`,
    `\\bOrca(?= (?:hosted|has seen in|can['’]t be added to more|leaves any))`,
    // The project and its makers.
    `\\bOrca(?= is open source| on GitHub)`,
    `\\b(?<=(?:improve|star|support|contribute to) )Orca\\b`
  ].join('|'),
  'gi'
)

// With "an" before it, which becomes "a".
const THIS_APP = /\b([Aa]n )?Orca\b/g
const rewritten = new Map<string, string>()

/** `withBloomName` in Bloom's own builds, and the text as it is anywhere else. */
export const ownText = (text: string): string => (namesBloom ? withBloomName(text) : text)

/** An English text with Bloom's name for this app. Runs before values are filled in, so a person's words stay. */
export function withBloomName(text: string): string {
  if (!text.includes('Orca')) {
    return text
  }
  const known = rewritten.get(text)
  if (known !== undefined) {
    return known
  }
  const kept = orcaItself(text)
  const result = text.replace(THIS_APP, (name, article: string | undefined, at: number) =>
    kept.has(at + (article?.length ?? 0)) ? name : `${article ? `${article[0]} ` : ''}Bloom`
  )
  rewritten.set(text, result)
  return result
}

/** Where an English text names something of Orca itself. */
export function orcaItself(text: string): Set<number> {
  return new Set(
    [...text.matchAll(NAMES_ORCA_ITSELF)].map(
      ({ 0: found, index }) => index + found.indexOf('Orca')
    )
  )
}
