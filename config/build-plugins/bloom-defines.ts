import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// The DMG for others leaves out two services of Orca and starts careful; the owner's own builds do not (blood/mac/README.md).
const without = new Set((process.env.BLOOM_WITHOUT ?? '').split(',').filter(Boolean))

/** What src/shared/bloom/bloom-build.ts reads. */
export const BLOOM_DEFINES = {
  BLOOM_FEEDBACK_OFF: JSON.stringify(without.has('feedback')),
  BLOOM_ORCA_ACCOUNT_OFF: JSON.stringify(without.has('orca-account')),
  BLOOM_FOR_OTHERS: JSON.stringify(process.env.BLOOM_FOR_OTHERS === '1')
}

/** The same for the compiled command line, of which the app loads parts, such as the hooks of the agents. */
export function putBloomDefinesInCli(outDir: string): void {
  const file = join(outDir, 'shared/bloom/bloom-build.js')
  let code = readFileSync(file, 'utf8')
  for (const [name, value] of Object.entries(BLOOM_DEFINES)) {
    const whole = new RegExp(`typeof ${name} !== ['"]undefined['"] &&\\s*${name}\\b`)
    if (!whole.test(code)) {
      throw new Error(`${name} is not in ${file}`)
    }
    code = code.replace(whole, value)
  }
  writeFileSync(file, code)
}
