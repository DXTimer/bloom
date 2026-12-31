// What a build of Bloom can leave out; electron.vite.config.ts fills these in from BLOOM_WITHOUT. Tests leave out nothing.
declare global {
  const BLOOM_FEEDBACK_OFF: boolean
  const BLOOM_ORCA_ACCOUNT_OFF: boolean
}
/** BLOOM_WITHOUT holds "feedback": nothing is sent to the people of Orca, and nothing offers it. */
export const feedbackOff = typeof BLOOM_FEEDBACK_OFF !== 'undefined' && BLOOM_FEEDBACK_OFF
/** BLOOM_WITHOUT holds "orca-account": no signing in to Orca, and so none of its cloud services. */
export const orcaAccountOff =
  typeof BLOOM_ORCA_ACCOUNT_OFF !== 'undefined' && BLOOM_ORCA_ACCOUNT_OFF
