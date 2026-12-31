// Which addresses of Orca may be in the Bloom for others, and which have to be gone.

/** Orca's services. Before building, services-off.mjs puts a name in their place that cannot exist on the internet. */
export const OFF = [
  [
    'https://push.onorca.dev',
    'https://push.off.invalid',
    'notifications to a phone; they hold text of chats'
  ],
  ['https://login.onorca.dev', 'https://login.off.invalid', 'signing in to Orca'],
  ['https://relay.onorca.dev', 'https://relay.off.invalid', 'the phone away from home'],
  ['https://share.onorca.dev', 'https://share.off.invalid', 'publishing pages, skills and bots'],
  [
    'https://connector.orca.dev',
    'https://connector.off.invalid',
    'bots in Slack, GitHub and others'
  ],
  ['https://orca.dev/v1/feedback', 'https://feedback.off.invalid', 'feedback and crash reports'],
  ['https://orca.dev/whats-new/', 'https://news.off.invalid/', 'news of Orca and its updates'],
  ['https://us.i.posthog.com', 'https://telemetry.off.invalid', 'usage data'],
  ["'share.orca.dev', 'share.onorca.dev'", "'share.off.invalid'", 'links to shared skills']
]

/** What looks like a place of Orca, or of a service that Orca reports to. */
export const PLACES =
  /(?:(?:[a-z0-9-]+\.)*(?:onorca\.dev|orca\.dev|stably\.ai|posthog\.com|sentry\.io|run\.app)(?![\w-])|raw\.githubusercontent\.com\/stablyai)(?:\/[\w./-]*)?|\bphc_[A-Za-z0-9]{20,}/gi

/** What may stay, each with its reason. Anything else stops the build. */
export const ALLOWED = [
  [/^orca\.dev\/plugins\/kill-list\.json$/, 'fetched: the public list of unsafe plugins'],
  [/^orca\.dev\/plugins\/stats\.json$/, 'fetched: how often a plugin was installed'],
  [
    /^raw\.githubusercontent\.com\/stablyai\/orca\//,
    'fetched: public lists, such as which version of an agent a model needs'
  ],
  [
    /^antigravity-cli-auto-updater-\d+\.us-central1\.run\.app(\/|$)/,
    "fetched: Google's list with the newest Antigravity"
  ],
  [
    /^orca\.dev\/docs\/oauth\/client-metadata\.json$/,
    'the name under which a bot signs in to a tool of the person; that tool reads it'
  ],
  [
    /^orca\.dev(\/(docs|changelog|download|plugins|privacy)(\/|$).*)?$/,
    "Orca's web pages; opened only when the person clicks"
  ],
  [
    /^app\.orca\.dev(\/(bots|skills)\/share)?$/,
    'an example of a link, in parts that this build does not show'
  ],
  [
    /^(www\.)?onorca\.dev(\/(plugins|privacy))?$/,
    "Orca's web pages, in guides for agents and for a Google sign-in"
  ],
  [/^com\.stablyai\.orca\.dev$/, 'the ID of an app, not an address'],
  [/^downloads\.orca\.dev$/, 'compared with the package sources of a Linux computer; not fetched'],
  [/^stably\.ai$/, 'the help address of Orca, help@stably.ai'],
  [
    /^(us|eu|us-assets|eu-assets)\.i\.posthog\.com$/,
    'inside the library for usage data, which does not start without a key'
  ],
  [/^posthog\.com\/docs\//, 'web pages named in that library'],
  [/^mcp\.posthog\.com\/mcp$/, "a person's own PostHog, when they connect it to a bot"],
  [/^sentry\.io\/organizations$/, "a person's own Sentry, when they connect it to a bot"]
]
