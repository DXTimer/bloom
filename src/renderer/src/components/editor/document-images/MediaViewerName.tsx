import { MiddleEllipsisLabel } from '@/components/new-workspace/run-target/MiddleEllipsisLabel'

/** A picture's name on its one line under it; screen readers have it as the viewer's title. */
export function MediaViewerName({ name }: { name: string }): React.JSX.Element {
  return (
    <span
      aria-hidden
      title={name}
      data-media-viewer-name=""
      className="pointer-events-auto grid h-4 max-w-[min(100%,40rem)] min-w-0 text-center text-xs text-muted-foreground"
    >
      {/* Unseen, it makes the line as wide as the whole name, as far as that fits. */}
      <span className="invisible h-0 overflow-hidden px-1 whitespace-pre">{name}</span>
      <MiddleEllipsisLabel text={name} />
    </span>
  )
}
