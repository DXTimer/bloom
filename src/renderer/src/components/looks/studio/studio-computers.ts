import { useSidebarHostScopeOptions } from '@/components/sidebar/worktree-list/controls/use-sidebar-host-scope-options'
import {
  getSidebarHostHealthLabel,
  type SidebarHostOption
} from '@/components/sidebar/worktree-list/controls/sidebar-host-options'
import { useTranslate } from '@/i18n/use-translate'
import { translateHostDisplayLabel } from '@/runtime/hosts/display/execution-host-label'
import { getExecutionHostIdForWorktree } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { ALL_EXECUTION_HOSTS_SCOPE } from '#shared/execution-host/execution-host'
import { pickerExecutionHosts } from '#shared/execution-host/managed-orcad-execution-host'
import {
  getCheckedHostRows,
  toggleVisibleHostRow
} from '#shared/workspace-view/workspace-host-visibility'

export type StudioComputer = {
  id: string
  name: string
  state: string
  tone: 'on' | 'waiting' | 'off'
  /** Its threads are listed. */
  listed: boolean
  /** The open session runs here; with none open, this computer. */
  current: boolean
  toggle: () => void
}

const TONES: Partial<Record<SidebarHostOption['health'], StudioComputer['tone']>> = {
  local: 'on',
  available: 'on',
  connecting: 'waiting',
  provisioning: 'waiting',
  waking: 'waiting'
}

/** The computers Orca knows, with the same filter as the sidebar's Hosts menu. */
export function useStudioComputers(): { computers: StudioComputer[]; showAll: () => void } {
  const t = useTranslate()
  const { hostOptions } = useSidebarHostScopeOptions()
  const visibleIds = useAppStoreKey('visibleWorkspaceHostIds')
  const activeHostId = useAppStore((state) =>
    state.activeWorktreeId
      ? (state.activeWorkspaceExecutionHostId ??
        getExecutionHostIdForWorktree(state, state.activeWorktreeId))
      : 'local'
  )
  const rows = pickerExecutionHosts(hostOptions)
  const checked = new Set(
    (visibleIds ? getCheckedHostRows(rows, visibleIds) : rows).map((host) => host.id)
  )
  return {
    computers: rows.map((host) => ({
      id: host.id,
      name: translateHostDisplayLabel(host, t),
      state: getSidebarHostHealthLabel(host.health, host.blockedReason, t, host.vmState),
      tone: TONES[host.health] ?? 'off',
      listed: checked.has(host.id),
      current: host.id === activeHostId || host.aliasHostIds?.includes(activeHostId) === true,
      toggle: () => {
        const next = toggleVisibleHostRow(hostOptions, visibleIds, host)
        if (next !== undefined) {
          appStoreActions.setVisibleWorkspaceHostIds(next)
        }
      }
    })),
    showAll: () => appStoreActions.setWorkspaceHostScope(ALL_EXECUTION_HOSTS_SCOPE)
  }
}

/** The computer a workspace is on, as the Computer menu names it. */
export function useStudioComputerName(worktreeId: string | null | undefined): string | null {
  const t = useTranslate()
  const { hostOptions } = useSidebarHostScopeOptions()
  const hostId = useAppStore((state) =>
    worktreeId ? getExecutionHostIdForWorktree(state, worktreeId) : null
  )
  const host = pickerExecutionHosts(hostOptions).find(
    ({ id, aliasHostIds }) => id === hostId || (hostId && aliasHostIds?.includes(hostId))
  )
  return host ? translateHostDisplayLabel(host, t) : null
}
