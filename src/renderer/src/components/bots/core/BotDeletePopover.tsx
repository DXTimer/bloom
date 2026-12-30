// Delete bot…, asked beside the row or button it came from, so the rest of the app stays in view.
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { selectFolderWorkspaceOnHost } from '@/store/workspaces/catalog/folder-workspace-record-index'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotDeleteRequest } from './bot-delete-request'
import { botFolderDisplay } from './bot-presentation'
import { deleteConfirmedBot } from './delete-confirmed-bot'

const NAMES_SHOWN = 5
/** The popover's w-72, its offset and its distance to the window's edge. */
const ROOM_BESIDE = 288 + 8 + 8

/** The row, cut short where neither side has room, so the popover lies over its end and not off screen. */
function anchorWithRoom({
  anchor,
  side
}: BotDeleteRequest): Pick<Element, 'getBoundingClientRect'> {
  return {
    getBoundingClientRect: () => {
      const rect = anchor.getBoundingClientRect()
      const right = window.innerWidth - ROOM_BESIDE
      return side === 'top' || rect.right <= right || rect.left >= ROOM_BESIDE
        ? rect
        : new DOMRect(rect.left, rect.top, Math.max(0, right - rect.left), rect.height)
    }
  }
}

function namesSummary(bots: readonly Bot[], t: Translate): string {
  const names = bots
    .slice(0, NAMES_SHOWN)
    .map((bot) => bot.name)
    .join(', ')
  const count = bots.length - NAMES_SHOWN
  return count > 0
    ? t('bots.batchMenu.andMore', '{{names}} and {{count}} more', { names, count })
    : names
}

function deleteCopy(
  bots: readonly Bot[],
  t: Translate
): { title: string; description: string; confirm: string } {
  const [bot] = bots
  if (bot && bots.length === 1) {
    const home = selectFolderWorkspaceOnHost(
      useAppStore.getState(),
      bot.folderWorkspaceId,
      bot.hostId
    )
    return {
      title: t('bots.row.deleteTitle', 'Delete {{name}}?', { name: bot.name }),
      description: t(
        'bots.row.deleteDescription',
        'Its folder stays at {{path}}, with its soul and memory.',
        { path: home?.folderPath ?? botFolderDisplay(bot.folder) }
      ),
      confirm: t('bots.row.deleteConfirm', 'Delete bot')
    }
  }
  const count = bots.length
  return {
    title: t('bots.batchMenu.deleteTitle', 'Delete {{count}} bots?', {
      count,
      defaultValue_one: 'Delete {{count}} bot?'
    }),
    description: t(
      'bots.batchMenu.deleteDescription',
      'Their folders stay on disk, with their soul and memory: {{names}}.',
      { names: namesSummary(bots, t) }
    ),
    confirm: t('bots.batchMenu.deleteConfirm', 'Delete {{count}} bots', {
      count,
      defaultValue_one: 'Delete {{count}} bot'
    })
  }
}

/** The opener, else the row's own focus stop; once both are deleted, the Bots heading. */
function returnFocus({ opener, anchor }: BotDeleteRequest): void {
  const row = anchor.element
  const before = opener instanceof HTMLElement && opener !== document.body ? opener : null
  const target = [
    before,
    row.matches('button') ? row : row.querySelector<HTMLElement>('[tabindex="0"], button'),
    document.querySelector<HTMLElement>('[data-sidebar-section-fold="bots"]')
  ].find((each) => each?.isConnected)
  target?.focus({ preventScroll: true })
}

export function BotDeletePopover({ request }: { request: BotDeleteRequest }): React.JSX.Element {
  const t = useTranslate()
  const titleId = useId()
  const descriptionId = useId()
  const [open, setOpen] = useState(true)
  const [busy, setBusy] = useState(false)
  // After a failure, only the bots that are still there.
  const [bots, setBots] = useState(request.bots)
  const [copy, setCopy] = useState(() => deleteCopy(request.bots, t))
  const [errors, setErrors] = useState<readonly string[]>([])
  const shown = useRef(true)
  const content = useRef<HTMLDivElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const [anchor] = useState(() => ({ current: anchorWithRoom(request) }))

  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])
  useEffect(() => {
    if (errors.length > 0 && content.current?.contains(document.activeElement)) {
      confirmButton.current?.focus()
    }
  }, [errors])

  const close = (): void => {
    shown.current = false
    setOpen(false)
  }
  const confirm = async (): Promise<void> => {
    // A disabled button drops the focus, which would leave the popover.
    content.current?.focus()
    setBusy(true)
    setErrors([])
    const failed: { bot: Bot; message: string }[] = []
    for (const bot of bots) {
      const message = await deleteConfirmedBot(bot)
      if (message !== null) {
        failed.push({ bot, message })
      }
    }
    if (failed.length === 0) {
      close()
      request.onDeleted?.()
      return
    }
    const messages = failed.map(({ bot, message }) =>
      request.bots.length > 1 ? `${bot.name}: ${message}` : message
    )
    if (!shown.current) {
      // Dismissed meanwhile, so there is no place left for it here.
      messages.forEach((message) => toast.error(message))
      return
    }
    const left = failed.map(({ bot }) => bot)
    setBusy(false)
    setBots(left)
    setCopy(deleteCopy(left, t))
    setErrors(messages)
  }

  return (
    <Popover open={open} onOpenChange={(next) => !next && close()}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        ref={content}
        side={request.side}
        align="start"
        sideOffset={8}
        collisionPadding={8}
        sticky="always"
        // The Blood sidebar moves its rows without a scroll event.
        updatePositionStrategy="always"
        scrollable
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="flex max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-1rem)] flex-col gap-3 p-3"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          cancelButton.current?.focus()
        }}
        onFocusOutside={(event) => {
          // Closing the deleted bot's tabs moves the focus.
          if (busy) {
            event.preventDefault()
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // A click elsewhere has already put the focus where it belongs.
          if (!document.activeElement || document.activeElement === document.body) {
            returnFocus(request)
          }
        }}
      >
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-sm leading-snug font-semibold wrap-anywhere">
            {copy.title}
          </h2>
          <p id={descriptionId} className="text-xs text-muted-foreground wrap-anywhere">
            {copy.description}
          </p>
        </div>
        {errors.length > 0 ? (
          <div role="alert" className="flex flex-col gap-1 text-xs text-destructive wrap-anywhere">
            {errors.map((message, index) => (
              <p key={index}>{message}</p>
            ))}
          </div>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          {busy ? (
            <DelayedLoadingStatus
              label={t('bots.automations.deleting', 'Deleting…')}
              className="mr-auto"
            />
          ) : null}
          <Button ref={cancelButton} type="button" variant="ghost" size="sm" onClick={close}>
            {t('auto.components.confirmation.dialog.56f5c60e0c', 'Cancel')}
          </Button>
          <Button
            ref={confirmButton}
            type="button"
            variant="destructive"
            size="sm"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {copy.confirm}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
