import { ChevronRight, CodeXml } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { NATIVE_CHAT_TURN_DIFF_SETTING_SECTION_ID } from '../../../settings/chat/native-chat-turn-diff-setting-target'
import { DiffLineCounts } from '../../../right-sidebar/source-control/listing/diff-line-counts'
import { NativeChatDiffCard } from './NativeChatDiffCard'
import { warmNativeChatDiffCard } from './native-chat-diff-card-body-preload'
import { NativeChatFileCard } from '../../files/NativeChatFileCard'
import { useNativeChatChangedFileOpen } from '../../files/use-native-chat-changed-file-open'
import { useNativeChatFileOpen } from '../../links/actions/native-chat-link-click-context'
import { getRelativePathInsideRoot } from '@/lib/path'
import { NativeChatExpandable } from '../../messages/disclosure/NativeChatExpandable'
import {
  NativeChatCardHideButton,
  NATIVE_CHAT_HIDEABLE_CARD_CLASS
} from '../../messages/disclosure/NativeChatCardHideButton'
import { useNativeChatDisclosure } from '../../messages/disclosure/native-chat-disclosure-store'
import {
  NATIVE_CHAT_CARD_CLASS,
  NATIVE_CHAT_CARD_HEAD_CLASS
} from '../../turn-cards/native-chat-card-class'
import { useNativeChatTurnCards } from '../../turn-cards/use-native-chat-turn-cards'
import {
  nativeChatTimelineChevronStateClass,
  NativeChatTimelineRightSlot
} from '../../messages/events/native-chat-timeline-row'
import { nativeChatEditFilePatchText } from '#shared/native-chat/tools/native-chat-edit-cards'
import type { NativeChatEditFile } from '#shared/native-chat/tools/native-chat-edit-model'
import { nativeChatEditFileBaseName } from '../../../../../../shared/native-chat/tools/native-chat-edit-model'
import { NativeChatCopyButton } from '../../messages/actions/NativeChatCopyButton'
import { NATIVE_CHAT_TURN_DIFF_SHOWN_FILES } from '../../viewport/virtualization/native-chat-row-height-estimate'
import {
  nativeChatTurnDiffEditFile,
  type NativeChatTurnDiff,
  type NativeChatTurnDiffFile
} from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import { visibleWithOverflow } from '../../../../../../shared/list-overflow'

/** The file's one change, when its row says all its header would: a rename, a cut or a second edit needs that header. */
function headlessPatch(file: NativeChatTurnDiffFile): NativeChatEditFile | undefined {
  const [edit, ...others] = file.edits
  const patch = edit && others.length === 0 ? nativeChatTurnDiffEditFile(edit) : undefined
  return patch && patch.lines.length > 0 && !patch.truncated && !patch.oldPath ? patch : undefined
}

function TurnDiffFilePatches({
  file,
  headless = false
}: {
  file: NativeChatTurnDiffFile
  headless?: boolean
}): React.JSX.Element {
  return (
    <div className="pl-1.5">
      {file.edits.map((edit) => {
        const patch = nativeChatTurnDiffEditFile(edit)
        return patch ? (
          <NativeChatDiffCard
            key={`${edit.target.messageId}:${edit.target.editKey}:${edit.fileIndex}`}
            file={patch}
            headless={headless && headlessPatch(file) !== undefined}
            initialOpen
            disclosureKey={`turn-diff-card:${edit.target.messageId}:${edit.target.editKey}:${edit.fileIndex}`}
          />
        ) : null
      })}
    </div>
  )
}

function TurnDiffFileRow({
  file,
  headless,
  initialOpen = false,
  hideButton
}: {
  file: NativeChatTurnDiffFile
  /** Its row already names the file, so one change needs no header. */
  headless?: boolean
  /** Its change shows at once, cut short. */
  initialOpen?: boolean
  hideButton?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const name = nativeChatEditFileBaseName(file.path)
  const disclosureKey = `turn-diff:${file.edits[0]?.target.messageId}:${file.path}`
  const { open, setOpen } = useNativeChatDisclosure(disclosureKey, initialOpen)
  // Deleted by this turn: nothing to open, though the chevron still shows what it removed.
  const sole = headless && open ? headlessPatch(file) : undefined
  const openAction = useNativeChatChangedFileOpen(file.path, !file.deleted)
  const worktreePath = useNativeChatFileOpen()?.worktreePath ?? null
  // Agents often name files absolutely; the chat's own directory is noise in a narrow row.
  const shownPath = getRelativePathInsideRoot(file.path, worktreePath) ?? file.path
  return (
    <div>
      <div className="group/timeline-row flex min-w-0 items-center gap-0.5">
        <NativeChatFileCard
          variant="row"
          path={file.path}
          name={name}
          detail={shownPath.slice(0, -name.length)}
          meta={
            <>
              {file.deleted ? (
                <span>{t('components.native-chat.turnDiff.deleted', 'Deleted')}</span>
              ) : null}
              <DiffLineCounts added={file.added} removed={file.removed} size="sm" />
            </>
          }
          action={openAction}
        />
        {hideButton}
        {sole ? (
          <NativeChatCopyButton
            text={nativeChatEditFilePatchText(sole.lines)}
            label={t('components.native-chat.tool.copyDiff', 'Copy diff')}
          />
        ) : null}
        <Button
          variant="ghost"
          size="icon-xs"
          className="shrink-0"
          aria-expanded={open}
          aria-label={t('components.native-chat.turnDiff.showDiff', 'Show diff: {{path}}', {
            path: file.path
          })}
          onClick={() => setOpen(!open)}
          // Its patches open with the row, before a card of theirs could load the grammar.
          onPointerEnter={() => warmNativeChatDiffCard(file.path)}
          onFocus={() => warmNativeChatDiffCard(file.path)}
        >
          <ChevronRight
            aria-hidden
            // Always shown: hidden, its slot reads as lopsided padding beside the counts.
            className={cn('size-3.5', nativeChatTimelineChevronStateClass(open, false))}
          />
        </Button>
      </div>
      <NativeChatExpandable open={open}>
        {initialOpen ? (
          <div className="max-h-60 overflow-y-auto scrollbar-sleek">
            <TurnDiffFilePatches file={file} headless={headless} />
          </div>
        ) : (
          <TurnDiffFilePatches file={file} headless={headless} />
        )}
      </NativeChatExpandable>
    </div>
  )
}

export function NativeChatTurnDiffRollup({
  diff,
  latest = false
}: {
  diff: NativeChatTurnDiff
  /** The conversation's newest turn, whose changes Studio starts open. */
  latest?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const turnCards = useNativeChatTurnCards()
  const card = useNativeChatDisclosure(
    `key-changes:${diff.files[0]?.edits[0]?.target.messageId}`,
    latest
  )
  const { open: showAll, setOpen: setShowAll } = useNativeChatDisclosure(
    `turn-diff-files:${diff.files[0]?.edits[0]?.target.messageId}`,
    false
  )
  const { visible: files, hiddenCount: remaining } = visibleWithOverflow(
    diff.files,
    showAll ? diff.files.length : NATIVE_CHAT_TURN_DIFF_SHOWN_FILES
  )
  const hideButton = (
    <NativeChatCardHideButton
      updates={{ nativeChatTurnDiffSummary: false }}
      settingSectionId={NATIVE_CHAT_TURN_DIFF_SETTING_SECTION_ID}
      hiddenMessage={t(
        'components.native-chat.turnDiff.hidden',
        "Orca won't show turn diffs anymore"
      )}
    />
  )
  const fileCount = t('components.native-chat.turnDiff.changedFiles', '{{count}} changed files', {
    count: diff.files.length,
    defaultValue_one: '{{count}} changed file'
  })
  const more =
    remaining > 0 ? (
      <Button variant="ghost" size="xs" onClick={() => setShowAll(true)}>
        {t('components.native-chat.turnDiff.showMoreFiles', 'Show {{count}} more', {
          count: remaining
        })}
      </Button>
    ) : null
  const partial = diff.truncated ? (
    <span>{t('components.native-chat.turnDiff.partial', 'Partial diff')}</span>
  ) : null
  if (turnCards) {
    return (
      <Collapsible open={card.open} onOpenChange={card.setOpen} asChild>
        <div
          data-native-chat-key-changes=""
          className={cn(NATIVE_CHAT_HIDEABLE_CARD_CLASS, NATIVE_CHAT_CARD_CLASS)}
        >
          <div className="relative">
            <CollapsibleTrigger asChild>
              <button type="button" className={NATIVE_CHAT_CARD_HEAD_CLASS}>
                <CodeXml aria-hidden className="mt-0.5 size-4 shrink-0 self-start text-primary" />
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5">
                  <span className="font-semibold text-chat-foreground-strong">
                    {t('studio.chat.keyChanges', 'Key changes')}
                  </span>
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-chat-foreground-faint">
                    {fileCount}
                    <DiffLineCounts added={diff.added} removed={diff.removed} size="sm" />
                    {partial}
                  </span>
                </span>
                <NativeChatTimelineRightSlot
                  kind="chevron"
                  revealOnHover={false}
                  open={card.open}
                  className="size-4"
                />
              </button>
            </CollapsibleTrigger>
            <div className="absolute inset-y-0 right-10 flex items-center">{hideButton}</div>
          </div>
          <CollapsibleContent animation="height">
            <div className="space-y-1.5 px-2 pb-3 text-xs text-chat-foreground-faint">
              {files.map((file, index) => (
                <TurnDiffFileRow key={file.path} file={file} headless initialOpen={index === 0} />
              ))}
              {more}
            </div>
          </CollapsibleContent>
        </div>
      </Collapsible>
    )
  }
  // One whole file is its own summary: the row alone, one line tall, carries the Hide button.
  const single = diff.files.length === 1 && !diff.truncated
  return (
    <div
      className={`${NATIVE_CHAT_HIDEABLE_CARD_CLASS} rounded-lg border border-chat-code-border text-xs text-chat-foreground-faint ${single ? 'px-1 py-1.5' : 'px-2 py-3'}`}
    >
      {single ? null : (
        <div className="flex min-w-0 items-center gap-1.5 px-1.5 pb-2">
          <span className="flex min-w-0 items-baseline gap-1.5 overflow-x-clip">
            <span className="min-w-0 truncate">{fileCount}</span>
            <DiffLineCounts added={diff.added} removed={diff.removed} size="sm" />
            {partial}
          </span>
          {hideButton}
        </div>
      )}
      <div className="space-y-1.5">
        {files.map((file) => (
          <TurnDiffFileRow
            key={file.path}
            file={file}
            hideButton={single ? hideButton : undefined}
          />
        ))}
        {more}
      </div>
    </div>
  )
}
