export const PLAYER_HOME_URL = 'https://www.youtube.com/'

const VIDEO_ID = /^[\w-]{6,20}$/
const KEPT = ['list', 'index', 't']

function webAddress(text: string): URL | null {
  const trimmed = text.trim()
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    return url.username || url.password || url.port ? null : url
  } catch {
    return null
  }
}

const isYouTubeHost = (host: string): boolean =>
  host === 'youtube.com' || host.endsWith('.youtube.com')

function watch(id: string | undefined, from: URL): string | null {
  if (!id || !VIDEO_ID.test(id)) {
    return null
  }
  const url = new URL('/watch', PLAYER_HOME_URL)
  url.searchParams.set('v', id)
  for (const key of KEPT) {
    const value = from.searchParams.get(key) ?? (key === 't' ? from.searchParams.get('start') : '')
    if (value) {
      url.searchParams.set(key, value)
    }
  }
  return url.href
}

/** The page to open for what a person pasted, or null when it is not an address of YouTube. */
export function playerLink(text: string): string | null {
  const url = webAddress(text)
  if (!url || /\s/.test(text.trim())) {
    return null
  }
  const [, first = '', second] = url.pathname.split('/')
  if (url.hostname === 'youtu.be') {
    return watch(first, url)
  }
  if (url.hostname === 'www.youtube-nocookie.com') {
    return first === 'embed' ? watch(second, url) : null
  }
  if (!isYouTubeHost(url.hostname) || first === 'redirect') {
    return null
  }
  if (first === 'embed' || first === 'v') {
    return watch(second, url)
  }
  if (first === 'watch') {
    return watch(url.searchParams.get('v') ?? undefined, url)
  }
  url.protocol = 'https:'
  if (['youtube.com', 'm.youtube.com'].includes(url.hostname)) {
    url.hostname = 'www.youtube.com'
  }
  url.searchParams.delete('si')
  return url.href
}

/** Whether a link shows something to play, so it can be sent to the player. */
export function isPlayableLink(text: string): boolean {
  const link = playerLink(text)
  return link !== null && /^\/(?:watch|playlist|shorts\/|live\/)/.test(new URL(link).pathname)
}

/** Pages the player itself may show: YouTube, and Google's own pages for signing in to it. */
export function isPlayerPage(address: string): boolean {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.port) {
    return false
  }
  if (isYouTubeHost(url.hostname)) {
    return !url.pathname.startsWith('/redirect')
  }
  return (
    /^accounts\.google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/.test(url.hostname) ||
    ['consent.google.com', 'gds.google.com'].includes(url.hostname)
  )
}

/** Google's page that says a browser may not sign in. */
export function isSignInRefused(address: string): boolean {
  return (
    isPlayerPage(address) && /\/signin\/(?:v\d\/)?rejected|\/deniedsigninrejected/.test(address)
  )
}

/** The same video in the page's own address, however else the address changed. */
export const playerVideoKey = (address: string): string => {
  const link = playerLink(address)
  const url = link ? new URL(link) : null
  return url ? (url.searchParams.get('v') ?? `${url.pathname}${url.search}`) : address
}
