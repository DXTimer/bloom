import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

const ID = lazyZodSchema(() => z.string().trim().min(1).max(500))

export const JobCostsChatParams = lazyZodSchema(() => z.object({ sessionId: ID }))
export const JobCostsItemParams = lazyZodSchema(() => z.object({ itemUid: ID }))
export const JobCostsWorkerParams = lazyZodSchema(() => z.object({ dispatchId: ID }))
