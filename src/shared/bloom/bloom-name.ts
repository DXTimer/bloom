/**
 * Bloom is a changed copy of Orca, and its texts come from Orca. Where they name this app, they say Bloom; where they
 * name something of Orca itself, they stay: the account and cloud, the server on another computer, the app for the
 * phone, the command `orca` with its skills and plugins, another Orca, the company and its project.
 */
const NAMES_ORCA_ITSELF = new RegExp(
  [
    // What follows says it is a thing of Orca.
    `\\bOrca(?=(?:['’]s)?(?: (?:SSH|remote|headless|official))?[ -](?:accounts?|cloud|relay|servers?|hosts?|clients?|mobile|cli|commands?|team|company|docs?|documentation|sign-ins?|logins?|github app|repository|repo|plugins?|marketplace|catalog|connectors?|release build|runtime)\\b)`,
    `\\bOrca(?= (?:cli |computer use |orchestration |linear |agent )?skills?\\b)`,
    // On another computer.
    `\\bOrca(?=(?:['’]s)? (?:(?!(?:detects|finds|sees|shows|reads|opens|creates|starts|keeps|checks) )[a-z]+ )?(?:is |isn['’]t |was |runs |already runs |installed |running )?(?:set up |reachable )?(?:on|for) (?:\\{\\{(?:host|machine|server|label|name|value0)\\}\\}|the (?:other |remote |ssh )?(?:host|server|vm)|th(?:is|at) (?:host|server|vm|wsl host|ssh host|device|phone)|another (?:computer|host|machine)|your (?:ssh hosts?|phone|computer)|(?:an|the) (?:empty )?(?:ssh )?host))`,
    `\\b(?<=[Uu]pdate )Orca(?= on (?!this (?:computer|machine|device|mac)|both ))`,
    `\\b(?<=\\{\\{host\\}\\} needs an )Orca(?= update)`,
    `\\bOrca(?= in (?:this WSL host|\\{\\{distro\\}\\}|this distro))`,
    `\\b(?<=(?:another|other|newer|older|different|previous|this server['’]s|the host['’]s|older versions? of|previous versions? of|another version of) )Orca\\b(?! (?:surface|window|instance|tab)s?\\b)`,
    `\\bOrca(?= older than )`,
    // The account of the person, and the app for the phone.
    `\\b(?<=[Ss]ign(?:ed|ing|s)? (?:(?:this \\w+|\\{\\{host\\}\\}) )?(?:in|out|back in)(?: again)? (?:to|of|with) )Orca\\b`,
    `\\bOrca(?= (?:app )?(?:for (?:iOS|iPhone|Android|mobile)|on (?:the App Store|Google Play|(?:your|the) (?:phone|iPhone|iPad))))`,
    `\\bOrca(?= app on (?:this|that|your|the) (?:phone|device|iPhone))`,
    // The bot and the app of Orca in other services.
    `\\bOrca(?=(?: app| bot)? (?:stays |is |was )?(?:in|from|to|on) (?:Slack|Discord|Telegram|Lark|Feishu|GitHub|Linear|Teams)\\b)`,
    `@Orca\\b`,
    `\\b(?<=the )Orca(?= app (?:only|stays))`,
    `\\bOrca(?= (?:hosted|has seen in|can['’]t be added to more|leaves any))`,
    `\\bOrca(?= (?:wasn['’]t approved in Slack|is an app for AI assistants|can then set up assistants|is allowed at))`,
    `\\b(?<=(?:no longer trusts|company allows|limited|[Aa]llow|has to allow) )Orca(?= (?:once|to certain people)|\\.)`,
    // On another computer, without its name.
    `\\bOrca(?= (?:over the old version|restarts there|app on that computer))`,
    `\\b(?<=owner of this bot has to update )Orca\\b`,
    `\\b(?<=(?: its|projects need the|run only in the|there and open the) )Orca(?= app\\b)`,
    // The project and its makers.
    `\\b(?<=based on )Orca\\b`,
    // Its version, in About.
    `(?<=\\()Orca(?= \\{\\{value\\}\\}\\))`,
    `\\bOrca(?= official$)`,
    `\\bOrca(?= is open source| on GitHub)`,
    `\\b(?<=(?:improve|star|support|contribute to) )Orca\\b`
  ].join('|'),
  'gi'
)

// With "an" before it, which becomes "a". Not in a path, a header or an address: X-Orca-Token, /Orca, Orca.app.
const THIS_APP =
  /(?<![/\\_.@#$]|(?<!\b[Nn]on)-)\b([Aa]n )?Orca\b(?![/\\_]|\.(?:app|exe|dmg|desktop)\b|(?:['’]s)? [\w ]+\.app\b)/g

export type NameEdit = { start: number; end: number; text: string }

/** Where an English text names this app, and what stands there in Bloom. */
export function bloomNameEdits(text: string): NameEdit[] {
  if (!text.includes('Orca')) {
    return []
  }
  const kept = orcaItself(text)
  return [...text.matchAll(THIS_APP)].flatMap(({ 0: found, 1: article, index }) =>
    kept.has(index + (article?.length ?? 0))
      ? []
      : [
          {
            start: index,
            end: index + found.length,
            text: `${article ? `${article[0]} ` : ''}Bloom`
          }
        ]
  )
}

/** An English text with Bloom's name for this app; in a template, before its values are filled in. */
export function withBloomName(text: string): string {
  let result = ''
  let at = 0
  for (const edit of bloomNameEdits(text)) {
    result += text.slice(at, edit.start) + edit.text
    at = edit.end
  }
  return result + text.slice(at)
}

/** Where an English text names something of Orca itself. */
export function orcaItself(text: string): Set<number> {
  return new Set(
    [...text.matchAll(NAMES_ORCA_ITSELF)].map(
      ({ 0: found, index }) => index + Math.max(0, found.indexOf('Orca'))
    )
  )
}
