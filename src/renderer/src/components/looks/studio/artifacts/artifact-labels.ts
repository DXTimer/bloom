import { nativeChatArtifactKey } from '#shared/native-chat/artifacts/native-chat-artifact'
import type { NativeChatArtifact } from '#shared/native-chat/artifacts/native-chat-artifact'
import { lookedDay } from '#shared/bots/look-around/bot-look-around'
import { classifyRemoteChatImageUrl } from '#shared/native-chat/media/remote-chat-image-url'
import { routeNativeChatHref } from '#shared/native-chat/file-access/native-chat-href-routing'
import { useIntlLocale, type Translate } from '@/i18n/use-translate'
import { useSystemHourCycle } from '@/i18n/use-system-hour-cycle'
import { basename } from '@/lib/path'

export function artifactTitle(artifact: NativeChatArtifact, t: Translate): string {
  if (artifact.title) {
    return artifact.title
  }
  if (artifact.kind === 'page') {
    return artifact.file.replace(/\.html$/, '')
  }
  const route = routeNativeChatHref(artifact.src)
  return (
    (route.kind === 'file' ? basename(route.pathText) : null) ||
    classifyRemoteChatImageUrl(artifact.src)?.displayHost ||
    t('studio.artifacts.image', 'Image')
  )
}

export function useArtifactClock(): (at: number) => string {
  const locale = useIntlLocale()
  const hourCycle = useSystemHourCycle()
  return (at) =>
    new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hourCycle }).format(at)
}

export type ArtifactDay = { key: string; name: string; artifacts: NativeChatArtifact[] }

export function artifactDays(
  artifacts: readonly NativeChatArtifact[],
  now: number,
  locale: string,
  t: Translate
): ArtifactDay[] {
  const thisYear = new Date(now).getFullYear()
  const days: ArtifactDay[] = []
  for (const artifact of artifacts) {
    const day = lookedDay(artifact.at, now)
    const name =
      day === 'today'
        ? t('studio.artifacts.today', 'Today')
        : day === 'yesterday'
          ? t('studio.artifacts.yesterday', 'Yesterday')
          : new Intl.DateTimeFormat(locale, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              ...(new Date(artifact.at).getFullYear() === thisYear ? {} : { year: 'numeric' })
            }).format(artifact.at)
    const last = days.at(-1)
    if (last?.name === name) {
      last.artifacts.push(artifact)
    } else {
      days.push({ key: nativeChatArtifactKey(artifact), name, artifacts: [artifact] })
    }
  }
  return days
}
