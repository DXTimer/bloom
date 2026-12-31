import nameTileDark from '../../../../../blood/mac/icon-source/tile-name-dark.svg'
import nameTileLight from '../../../../../blood/mac/icon-source/tile-name-light.svg'
import tileLight from '../../../../../resources/bloom/tile-light.png'
import tileDark from '../../../../../resources/bloom/tile-dark.png'
import { cn } from '@/lib/class-names'

function Tile({
  light,
  dark,
  className
}: {
  light: string
  dark: string
  className?: string
}): React.JSX.Element {
  return (
    <>
      <img src={light} alt="" aria-hidden className={cn('shrink-0 dark:hidden', className)} />
      <img src={dark} alt="" aria-hidden className={cn('hidden shrink-0 dark:block', className)} />
    </>
  )
}

/** Bloom's icon inside the app, light or dark with the app's theme. Decorative: the name stands beside it. */
export function BloomTile({ className }: { className?: string }): React.JSX.Element {
  return <Tile light={tileLight} dark={tileDark} className={className} />
}

/** The icon with the word Bloom in it, for 96px and more; smaller, the word cannot be read. Give the name as text too. */
export function BloomNameTile({ className }: { className?: string }): React.JSX.Element {
  return <Tile light={nameTileLight} dark={nameTileDark} className={className} />
}
