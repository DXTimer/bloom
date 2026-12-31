import { join } from 'node:path'
import { sharedOrcaUserDir } from '../../../credentials/orca-user-directory'

export const MANAGED_HOOK_SCRIPTS_DIR_NAME = 'agent-hooks'

// Parallel Orca instances must share one user-wide script path.
export function getSharedManagedScriptPath(scriptFileName: string): string {
  return join(sharedOrcaUserDir(), MANAGED_HOOK_SCRIPTS_DIR_NAME, scriptFileName)
}
