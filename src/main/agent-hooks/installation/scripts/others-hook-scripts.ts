import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { forOthers } from '#shared/bloom/bloom-build'
import { orcaUserDir, sharedOrcaUserDir } from '../../../credentials/orca-user-directory'

/**
 * Every Orca on a computer uses the scripts in ~/.orca/agent-hooks. The Bloom from the DMG adds what is missing and
 * renews what it wrote itself; a script of an installed Orca, or one the person changed, stays as it is.
 */
const RECORD = 'agent-hooks-written.json'

const sum = (content: string | Buffer): string => createHash('sha256').update(content).digest('hex')

function written(): Record<string, string> {
  try {
    const record: unknown = JSON.parse(readFileSync(join(orcaUserDir(), RECORD), 'utf8'))
    return record !== null && typeof record === 'object' && !Array.isArray(record)
      ? (record as Record<string, string>)
      : {}
  } catch {
    return {}
  }
}

const isShared = (path: string): boolean =>
  forOthers && dirname(path) === join(sharedOrcaUserDir(), 'agent-hooks')

/** `existing` is null when the file is there but cannot be read. */
export function belongsToOthers(path: string, existing: Buffer | null): boolean {
  return isShared(path) && (existing === null || written()[basename(path)] !== sum(existing))
}

export function rememberWritten(path: string, content: string | Buffer): void {
  if (!isShared(path)) {
    return
  }
  mkdirSync(orcaUserDir(), { recursive: true, mode: 0o700 })
  writeFileSync(
    join(orcaUserDir(), RECORD),
    `${JSON.stringify({ ...written(), [basename(path)]: sum(content) }, null, 2)}\n`,
    { mode: 0o600 }
  )
}
