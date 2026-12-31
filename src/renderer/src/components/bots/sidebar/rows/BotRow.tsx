import React, { useEffect } from 'react'
import { Server } from 'lucide-react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openBotWorkspace, updateBot } from '@/lib/bot-catalog'
import { routeWorkspaceSelectionToOwner } from '@/lib/workspace/ownership/window-ownership-client'
import { WindowMarkerBadge } from '@/components/window-ownership/WindowMarkerBadge'
import {
  endSharedBotPendingOpen,
  rememberSharedBotOpen,
  useSharedBotPendingOpen
} from '@/lib/shared-bot-pending-open'
import { endTeammateView } from '@/runtime/teammate-view/teammate-view-owner'
import { folderWorkspaceKey } from '../../../../../../shared/workspace/identity/workspace-scope'
import {
  homeOfPersonWorkspace,
  isPersonWorkspaceKey
} from '../../../../../../shared/workspace/identity/person-workspace-key'
import { useAppStore } from '@/store'
import { toast } from 'sonner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useBotUpNextUnseen } from '@/lib/bot-up-next-unseen'
import type { Bot } from '../../../../../../shared/bot-types'
import type { FolderWorkspace } from '../../../../../../shared/folder-workspaces/folder-workspace-types'
import { botErrorMessage } from '../../core/bot-presentation'
import {
  botFoldLiveStatus,
  type BotWorkspaceLiveCounts
} from '../../../../../../shared/bots/sidebar/bot-sidebar-workspaces'
import { botRowLineAt } from '#shared/bots/sidebar/bot-row-line'
import { BotAvatar } from '../../avatars/BotAvatar'
import { BotNeedsYouBadge } from '../../needs-you/BotNeedsYouBadge'
import { BotFolderNeedsYou } from '../../needs-you/BotFolderNeedsYou'
import { BotActivityAge, BotRowLineView } from './BotRowActivityLine'
import { BotRowMenuFooter, BotRowMenuItems } from './BotRowContextMenu'
import { BotRowWindowMenuItems } from './BotRowWindowMenuItems'
import { BotSidebarRow, type BotSidebarRowSelection } from './BotSidebarRow'
import { revealBotHome } from '../../needs-you/BotHoverNeedsYou'
import { BotHoverDetails, useBotRowDetails } from './BotHoverDetails'
import { usageLimitStopBadgeTip } from '../../core/BotUsageLimitMark'
import { BotUpNextCount } from '../../automations/BotUpNextCount'
import { holdBotPurpose, setBotPurpose } from '../../create/bot-purpose-cache'
import { botSidebarEntryKey } from '../../hosts/bot-sidebar-entry-keys'
import { BotShareMark, useBotShareLine } from '../../sharing/BotShareMark'
import {
  dialSharedBotHostNow,
  useSharedBotHostOf
} from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { BotTeamShareDialogHost } from '../../team-share/BotTeamShareDialogHost'
import { useBotPanelSharing } from '../../team-share/use-bot-panel-sharing'

type BotRowFold = {
  folded: boolean
  total: number
  counts: BotWorkspaceLiveCounts
  onToggle: () => void
}

type BotRowSubject = Pick<
  BotRowProps,
  'bot' | 'home' | 'isActive' | 'fold' | 'windowMarkerKey' | 'windowMarkerCounts' | 'asks'
>

type BotRowProps = {
  bot: Bot
  home: FolderWorkspace
  isActive: boolean
  onOpen: () => void
  /** The fold toggle for a bot with workspaces. */
  fold?: BotRowFold | null
  /** Set when another window owns this bot's home; renders as a quiet marker row with zero host reads. */
  windowMarkerKey?: string | null
  /** The marker row's workspaces, which it cannot unfold to show. */
  windowMarkerCounts?: BotWorkspaceLiveCounts
  /** The Bots section's reorder: this row is where a drag starts. */
  dragHandle?: boolean
  beginRename?: boolean
  onBeginRenameConsumed?: () => void
  selection?: BotSidebarRowSelection
  /** Its live asks as the list counts them; left out, whether its own status asks. */
  asks?: number
  /** Opens its next pending decision from its Needs you badge; left out, the badge only counts. */
  onReview?: (bot: Bot) => void
}

const NO_LIVE_WORKSPACES: BotWorkspaceLiveCounts = { permission: 0, working: 0 }

/** All a bot's row says, for the row itself and for a sidebar that draws it another way. */
export function useBotRowFacts({
  bot,
  home,
  isActive,
  fold = null,
  windowMarkerKey = null,
  windowMarkerCounts = NO_LIVE_WORKSPACES,
  asks
}: BotRowSubject) {
  const isMarker = Boolean(windowMarkerKey)
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const details = useBotRowDetails(bot, home, { skipHostReads: isMarker, asks })
  const { hostLabel, offline, description, line, quietLine, limit, now } = details
  const upNextNew = useBotUpNextUnseen(isMarker ? null : bot)
  const needsYou = offline ? 0 : details.attentionCount
  const pendingOpen = useSharedBotPendingOpen()
  const opening = !isMarker && pendingOpen?.hostId === bot.hostId && pendingOpen.botId === bot.id
  // A teammate's agent: its owner's computer runs it, named by the share mark, and only the owner manages it.
  const shared = useSharedBotHostOf(bot.hostId) !== null
  const hostPillLabel = shared ? null : hostLabel
  return {
    details,
    isMarker,
    shared,
    hostPillLabel,
    needsYou,
    upNextNew,
    isUnread: home.isUnread && !offline,
    isActive: isMarker ? false : isActive || opening,
    dimmed: bot.paused || offline,
    status: offline ? null : details.status,
    /** When its newest line happened, where the row says so. */
    ageAt: isMarker || offline || needsYou ? null : botRowLineAt(line),
    // The badge alone says it: its tip names the limit and when it resumes.
    stopTip:
      !isMarker && !offline && limit
        ? usageLimitStopBadgeTip(t, limit.stop, now, intlLocale)
        : null,
    hasLine:
      !isMarker &&
      Boolean(line || description || fold || upNextNew > 0 || hostPillLabel || offline),
    line: line?.kind === 'needYouElsewhere' && line.count <= needsYou ? quietLine : line,
    workersStatus: offline
      ? null
      : botFoldLiveStatus(isMarker ? windowMarkerCounts : (fold?.counts ?? NO_LIVE_WORKSPACES))
  }
}

/** The Bots search matches purposes from what each listed row shows; it never reads SOUL.md. */
export function useBotPurposeSaid(bot: Bot, isMarker: boolean, purpose: string | null): void {
  const key = botSidebarEntryKey(bot)
  useEffect(() => {
    if (!isMarker) {
      setBotPurpose(key, purpose)
    }
  }, [isMarker, key, purpose])
  useEffect(() => holdBotPurpose(key), [key])
}

export function BotRow({
  bot,
  home,
  isActive,
  onOpen,
  fold = null,
  windowMarkerKey = null,
  windowMarkerCounts = NO_LIVE_WORKSPACES,
  dragHandle = false,
  beginRename = false,
  onBeginRenameConsumed,
  selection,
  asks,
  onReview
}: BotRowProps): React.JSX.Element {
  const facts = useBotRowFacts({
    bot,
    home,
    isActive,
    fold,
    windowMarkerKey,
    windowMarkerCounts,
    asks
  })
  const { details, isMarker, shared, hostPillLabel, needsYou, upNextNew, isUnread } = facts
  const { workspaceId, down, offline, description, now } = details
  const shareLine = useBotShareLine(bot)
  useBotPurposeSaid(bot, isMarker, description)

  // Opening never unfolds; only the chevron folds. A double-click's second click renames, a held key repeats.
  const open = (event: { detail: number; repeat?: boolean }): void => {
    if (event.detail > 1 || event.repeat) {
      return
    }
    openBotFromSidebar(bot, onOpen)
  }
  const { sharing, setSharing, sharingOffered } = useBotPanelSharing()
  return (
    <>
      <BotSidebarRow
        entryKey={botSidebarEntryKey(bot)}
        avatar={<BotAvatar bot={bot} className="size-8 rounded-md text-sm" />}
        name={bot.name}
        nameMark={shareLine ? <BotShareMark line={shareLine} /> : null}
        windowBadge={
          isMarker && windowMarkerKey ? (
            <WindowMarkerBadge windowKey={windowMarkerKey} variant="icon" />
          ) : null
        }
        windowMarkerKey={windowMarkerKey}
        workspaceId={workspaceId}
        hostId={bot.hostId}
        status={facts.status}
        stopTip={facts.stopTip}
        isUnread={isUnread}
        isActive={facts.isActive}
        dimmed={facts.dimmed}
        actionsDisabled={offline || shared}
        dragHandle={dragHandle}
        beginRename={beginRename}
        onBeginRenameConsumed={onBeginRenameConsumed}
        onOpen={open}
        onRename={async (name) => {
          try {
            await updateBot(bot, { name })
          } catch (error) {
            throw new Error(botErrorMessage(error))
          }
        }}
        age={facts.ageAt === null ? null : <BotActivityAge at={facts.ageAt} />}
        needsYou={
          needsYou ? (
            onReview ? (
              <BotFolderNeedsYou
                name={bot.name}
                count={needsYou}
                tooltip={false}
                onPress={() => onReview(bot)}
              />
            ) : (
              <BotNeedsYouBadge count={needsYou} />
            )
          ) : null
        }
        line={
          facts.hasLine ? (
            <BotRowLineView
              line={facts.line}
              fallback={description}
              unread={isUnread}
              now={now}
              down={down}
              leading={hostPillLabel ? <BotRowHostIcon label={hostPillLabel} /> : null}
            />
          ) : null
        }
        lineEnd={upNextNew > 0 && !offline ? <BotUpNextCount count={upNextNew} /> : null}
        workersStatus={facts.workersStatus}
        fold={fold ? { open: !fold.folded, name: bot.name, onToggle: fold.onToggle } : null}
        hoverDetails={(keyboardFocus) => (
          <BotHoverDetails
            bot={bot}
            details={details}
            windowKey={windowMarkerKey}
            showHostOnFocus={keyboardFocus}
            onOpenHome={() => openBotHomePanelFromSidebar(bot, onOpen)}
          />
        )}
        menuHeader={
          <BotRowWindowMenuItems
            bot={bot}
            home={home}
            windowKey={windowMarkerKey}
            offline={offline}
          />
        }
        menuItems={
          shared ? null : (
            <BotRowMenuItems
              bot={bot}
              home={home}
              offline={offline}
              onShare={sharingOffered ? () => setSharing('people') : undefined}
            />
          )
        }
        menuFooter={shared ? null : <BotRowMenuFooter bot={bot} offline={offline} />}
        selection={selection}
      />
      {sharing === 'people' ? (
        <BotTeamShareDialogHost bot={bot} onClose={() => setSharing(null)} />
      ) : null}
    </>
  )
}

// Each row open; a fallback Home open still in flight yields to any later sidebar open.
let rowOpenClick = 0

function startSidebarBotOpen(bot: Bot, onOpened: () => void, current?: () => boolean): void {
  void openBotWorkspace(bot, current ? { current } : undefined)
    .then((opened) => {
      if (opened) {
        onOpened()
      }
    })
    .catch((error: unknown) => {
      toast.error(botErrorMessage(error))
    })
}

/** Opens the bot's workspace on its last active tab (falling back to Home if none); `onOpened` runs once opened. */
export function openBotFromSidebar(bot: Bot, onOpened: () => void): boolean {
  endSharedBotPendingOpen()
  rowOpenClick += 1
  const home = folderWorkspaceKey(bot.folderWorkspaceId)
  if (routeWorkspaceSelectionToOwner(home, bot.hostId)) {
    return false
  }
  const active = useAppStore.getState().activeWorktreeId
  // Clicking the agent's row while viewing a teammate's workspace leaves the view (settling unsaved edits first).
  if (active && isPersonWorkspaceKey(active) && homeOfPersonWorkspace(active) === home) {
    const click = rowOpenClick
    endTeammateView(home, 'agent-row', () => {
      startSidebarBotOpen(bot, onOpened, () => click === rowOpenClick)
    })
    return true
  }
  dialSharedBotHostNow(bot.hostId)
  // A shared agent its host hasn't listed has no home to open yet: it opens once listed.
  if (rememberSharedBotOpen(bot, (listed, current) => openBotWorkspace(listed, { current }))) {
    onOpened()
    return true
  }
  const click = rowOpenClick
  startSidebarBotOpen(bot, onOpened, () => click === rowOpenClick)
  return true
}

export function openBotHomePanelFromSidebar(bot: Bot, onOpened: () => void): void {
  openBotFromSidebar(bot, () => {
    onOpened()
    revealBotHome(bot)
  })
}

/** A paired server's bot: a glyph on its second line, the server's name in its tooltip, so the
 *  line keeps its width for what the bot is doing. */
function BotRowHostIcon({ label }: { label: string }): React.JSX.Element {
  const t = useTranslate()
  const tip = t('bots.row.runsOn', 'Runs on {{host}}', { host: label })
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={tip} className="flex shrink-0 items-center">
          <Server className="size-3" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{tip}</TooltipContent>
    </Tooltip>
  )
}
