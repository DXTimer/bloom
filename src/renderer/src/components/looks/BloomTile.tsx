import tileLight from '../../../../../resources/bloom/tile-light.png'
import tileDark from '../../../../../resources/bloom/tile-dark.png'
import { cn } from '@/lib/class-names'

/** Bloom's icon inside the app, light or dark with the app's theme. Decorative: the name stands beside it. */
export function BloomTile({ className }: { className?: string }): React.JSX.Element {
  return (
    <>
      <img src={tileLight} alt="" aria-hidden className={cn('shrink-0 dark:hidden', className)} />
      <img
        src={tileDark}
        alt=""
        aria-hidden
        className={cn('hidden shrink-0 dark:block', className)}
      />
    </>
  )
}
