import type { ComponentProps, ReactNode } from 'react'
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

export function StudioGroup({
  icon,
  title,
  children
}: {
  icon: ReactNode
  title: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className="mx-2 shrink-0 border-t border-worktree-sidebar-border py-2">
      <h2 className="flex h-7 items-center gap-2 px-2 text-xs font-semibold [&_svg]:size-4">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  )
}
