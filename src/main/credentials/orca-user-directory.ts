import { mkdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Bloom keeps sign-ins and keys in a folder of its own; its start file names it. */
export function orcaUserDir(): string {
  return process.env.ORCA_BLOOD_USER_DIR || sharedOrcaUserDir()
}

/** For what stands in the agents' own settings: every Orca build on a computer has to use the same files there. */
export function sharedOrcaUserDir(): string {
  return join(homedir(), '.orca')
}

export async function ensureOrcaUserDir(): Promise<void> {
  const dir = orcaUserDir()
  try {
    await stat(dir)
  } catch {
    await mkdir(dir, { recursive: true })
  }
}
