import { Pause, Play, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { pressPlayPause, usePlayer } from './player-store'

export function PlayerButton({
  label,
  className,
  onClick,
  children,
  ...rest
}: {
  label: string
  className?: string
  onClick?: () => void
  children: React.ReactNode
} & React.ComponentProps<typeof Button>): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          aria-label={label}
          className={className}
          onClick={onClick}
          {...rest}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function PlayPauseButton({ className }: { className?: string }): React.JSX.Element {
  const t = useTranslate()
  const playing = usePlayer().page?.playing === true
  return (
    <PlayerButton
      label={playing ? t('player.pause', 'Pause') : t('player.play', 'Play')}
      variant="ghost"
      className={className}
      onClick={pressPlayPause}
    >
      {playing ? (
        <Pause className="size-3.5 fill-current" />
      ) : (
        <Play className="size-3.5 fill-current" />
      )}
    </PlayerButton>
  )
}

export function NextButton({ className }: { className?: string }): React.JSX.Element | null {
  const t = useTranslate()
  const { page } = usePlayer()
  return page?.hasNext ? (
    <PlayerButton
      label={t('player.next', 'Next')}
      className={className}
      onClick={() => void window.api.player.press('next')}
    >
      <SkipForward className="size-3.5 fill-current" />
    </PlayerButton>
  ) : null
}

export function usePlayerTitle(): string {
  const t = useTranslate()
  const { video, open } = usePlayer()
  return video?.title || (open ? t('player.opening', 'Opening YouTube') : 'YouTube')
}

export function PlayerProgress(): React.JSX.Element {
  const { video } = usePlayer()
  const part = video?.duration ? Math.min(1, video.at / video.duration) : 0
  return (
    <div aria-hidden className="h-0.5 w-full shrink-0 overflow-hidden bg-border">
      <div
        className="h-full origin-left bg-primary transition-transform duration-1000 ease-linear motion-reduce:transition-none"
        style={{ transform: `scaleX(${part})` }}
      />
    </div>
  )
}
