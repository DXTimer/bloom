import { useId, type ComponentProps, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/class-names'

/** One line of the Studio sidebar. */
export function StudioRow({
  active = false,
  className,
  ...props
}: ComponentProps<'button'> & { active?: boolean }): React.JSX.Element {
  return (
    <button
      type="button"
      data-workspace-board-dismiss=""
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-7 w-full shrink-0 items-center gap-2 rounded-md px-2 text-left text-[13px] outline-none hover:transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring',
        active
          ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
          : 'text-worktree-sidebar-foreground hover:bg-worktree-sidebar-foreground/5',
        className
      )}
      {...props}
    />
  )
}

export type StudioFold = { folded: boolean; toggle: () => void }

export function StudioGroup({
  icon,
  title,
  fold,
  children
}: {
  icon: ReactNode
  title: string
  /** Makes the whole heading a button that folds what is under it. */
  fold?: StudioFold
  children: ReactNode
}): React.JSX.Element {
  const contentId = useId()
  const folded = fold?.folded ?? false
  const heading = (
    <>
      <span className="contents [&_svg]:size-4">{icon}</span>
      {title}
    </>
  )
  return (
    <section className="mx-2 shrink-0 border-t border-worktree-sidebar-border py-2">
      <h2 className="flex h-7 items-center gap-2 px-2 text-xs font-semibold">
        {fold ? (
          <button
            type="button"
            aria-expanded={!folded}
            aria-controls={contentId}
            className="-mx-2 flex h-full flex-1 items-center gap-2 rounded-md px-2 text-left text-muted-foreground/80 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
            onClick={fold.toggle}
          >
            {heading}
            <ChevronDown
              aria-hidden
              className={cn(
                '-ml-0.5 size-3 transition-transform motion-reduce:transition-none',
                folded && '-rotate-90'
              )}
            />
          </button>
        ) : (
          heading
        )}
      </h2>
      {fold ? (
        <div
          id={contentId}
          inert={folded}
          // As long as Blood slides the Projects header, which stands right above this group.
          className={cn(
            'grid transition-[grid-template-rows] duration-[260ms] ease-out motion-reduce:transition-none',
            folded ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
          )}
        >
          <div className="min-h-0 overflow-hidden">{children}</div>
        </div>
      ) : (
        children
      )}
    </section>
  )
}
