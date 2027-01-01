import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { openHttpLink } from '@/lib/browser/navigation/http-link-routing'
import { useAppStore } from '@/store'
import { PLAYER_HOME_URL } from '#shared/player/player-links'
import { playInPlayer, setPlayerLarge } from './player-store'

export function openInTab(url: string): void {
  openHttpLink(url, {
    worktreeId: useAppStore.getState().activeWorktreeId,
    forceInApp: true,
    sourceOwner: { kind: 'local' }
  })
}

/** In a tab, to look around and send a video here. With no workspace for a tab, large in the player itself. */
function openYouTube(): void {
  if (useAppStore.getState().activeWorktreeId) {
    openInTab(PLAYER_HOME_URL)
  } else {
    void playInPlayer(PLAYER_HOME_URL).then((open) => setPlayerLarge(open))
  }
}

/** Paste a link, or look for something on YouTube and send it here. */
export function PlayerChoose({ onDone }: { onDone?: () => void }): React.JSX.Element {
  const t = useTranslate()
  const [text, setText] = useState('')
  const [refused, setRefused] = useState(false)
  const errorId = useId()
  const play = async (value: string): Promise<void> => {
    if (await playInPlayer(value)) {
      setText('')
      onDone?.()
    } else {
      setRefused(true)
    }
  }
  return (
    <form
      className="flex flex-col gap-2 text-xs text-muted-foreground"
      onSubmit={(event) => {
        event.preventDefault()
        void play(text)
      }}
    >
      <p>
        {t(
          'player.choose.hint',
          'Paste a YouTube link, or open YouTube and choose “Play in the Player” in the menu of its tab.'
        )}
      </p>
      <div className="flex gap-1.5">
        <Input
          value={text}
          aria-label={t('player.choose.link', 'YouTube link')}
          placeholder={t('player.choose.link', 'YouTube link')}
          aria-invalid={refused}
          aria-describedby={refused ? errorId : undefined}
          density="compact"
          className="min-w-0 flex-1"
          onChange={(event) => {
            setText(event.target.value)
            setRefused(false)
          }}
        />
        <Button type="submit" size="xs" className="h-7" disabled={!text.trim()}>
          {t('player.choose.play', 'Play')}
        </Button>
      </div>
      {refused ? (
        <p id={errorId} role="alert" className="text-destructive">
          {t('player.choose.notYouTube', 'This is not a link to YouTube.')}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="xs"
        className="h-7 self-start"
        onClick={() => {
          onDone?.()
          openYouTube()
        }}
      >
        {t('player.choose.openYouTube', 'Open YouTube')}
      </Button>
    </form>
  )
}
