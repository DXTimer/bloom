// What Bloom's builds set and Orca's do not; electron.vite.config.ts fills these in. Tests see Orca's values.
declare global {
  const BLOOM_NAMES: boolean
  const BLOOM_FEEDBACK_OFF: boolean
  const BLOOM_ORCA_ACCOUNT_OFF: boolean
}
/** The texts name this app Bloom; see bloom-name.ts. */
export const namesBloom = typeof BLOOM_NAMES !== 'undefined' && BLOOM_NAMES
/** `feedback` is false in blood/services.json: nothing is sent to the people of Orca, and nothing offers it. */
export const feedbackOff = typeof BLOOM_FEEDBACK_OFF !== 'undefined' && BLOOM_FEEDBACK_OFF
/** `orcaAccount` is false in blood/services.json: no signing in to Orca, and so none of its cloud services. */
export const orcaAccountOff =
  typeof BLOOM_ORCA_ACCOUNT_OFF !== 'undefined' && BLOOM_ORCA_ACCOUNT_OFF
