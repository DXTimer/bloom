import { z } from 'zod'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'
import type {
  ProviderRateLimits,
  UsageRateLimitFailureKind
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { readFetchResponseJsonWithinLimit } from '../../../../shared/network/fetch-response-body'
import { getMainHttpClient } from '../../../network/http-client'
import { parseUsageRetryAfterMs } from '../usage-retry-after'

const TOKEN_PASS_CREDITS_URL = 'https://ai-gateway.vercel.sh/v1/credits'
const TOKEN_PASS_REQUEST_TIMEOUT_MS = 15_000
const TOKEN_PASS_MAX_RESPONSE_BYTES = 32_768
const SESSION_WINDOW_MINUTES = 300
const MONTH_WINDOW_MINUTES = 43_200
// Vercel documents the 5-hour limit as 20% of the month's credit; the month itself is not sent.
const WINDOW_LIMITS_PER_MONTH = 5

const Dollars = lazyZodSchema(() =>
  z
    .union([
      z.number().finite(),
      z
        .string()
        .max(64)
        .regex(/^-?\d+(?:\.\d+)?$/)
    ])
    .transform(Number)
)
const OptionalDollars = lazyZodSchema(() => Dollars.nullish().catch(null))
const OptionalTime = lazyZodSchema(() =>
  z
    .string()
    .max(64)
    .nullish()
    .catch(null)
    .transform((text) => {
      const ms = text ? Date.parse(text) : Number.NaN
      return Number.isFinite(ms) ? ms : null
    })
)

const TokenPassResponseSchema = lazyZodSchema(() =>
  z.object({
    token_pass: z
      .object({
        remaining: Dollars.nullable(),
        resets_at: OptionalTime,
        // An odd window only costs its bar, never the dollars left.
        window: z
          .object({ limit: OptionalDollars, used: OptionalDollars, resets_at: OptionalTime })
          .nullish()
          .catch(null)
      })
      .nullable()
  })
)

type TokenPassReading = Pick<ProviderRateLimits, 'session' | 'monthly' | 'planCredit'>

/** 'no-pass' when the key's team has no active pass; null when the answer is not one we know. */
export function parseTokenPassPayload(payload: unknown): TokenPassReading | 'no-pass' | null {
  const parsed = TokenPassResponseSchema.safeParse(payload)
  if (!parsed.success) {
    return null
  }
  const pass = parsed.data.token_pass
  if (!pass) {
    return 'no-pass'
  }
  const remaining = pass.remaining === null ? null : Math.max(0, pass.remaining)
  const limit = pass.window?.limit && pass.window.limit > 0 ? pass.window.limit : null
  const used = pass.window?.used ?? null
  const month = limit === null ? null : roundCents(limit * WINDOW_LIMITS_PER_MONTH)
  const total = month !== null && remaining !== null && remaining <= month ? month : null
  return {
    session:
      limit !== null && used !== null
        ? usageWindow(used / limit, SESSION_WINDOW_MINUTES, pass.window?.resets_at ?? null)
        : null,
    monthly:
      total !== null && remaining !== null
        ? usageWindow((total - remaining) / total, MONTH_WINDOW_MINUTES, pass.resets_at)
        : null,
    planCredit: { currencyCode: 'USD', remaining, total, resetsAt: pass.resets_at }
  }
}

function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100
}

function usageWindow(
  usedShare: number,
  windowMinutes: number,
  resetsAt: number | null
): NonNullable<ProviderRateLimits['session']> {
  return {
    usedPercent: Math.min(100, Math.max(0, usedShare * 100)),
    windowMinutes,
    resetsAt,
    resetDescription: null
  }
}

export function tokenPassFailure(
  error: string | null,
  failureKind: UsageRateLimitFailureKind,
  extra?: { status?: 'error' | 'unavailable'; retryAtMs?: number }
): ProviderRateLimits {
  return {
    provider: 'token-pass',
    session: null,
    weekly: null,
    monthly: null,
    planCredit: null,
    updatedAt: Date.now(),
    error,
    status: extra?.status ?? 'error',
    usageMetadata: {
      source: 'web',
      failureKind,
      ...(extra?.retryAtMs ? { retryAtMs: extra.retryAtMs } : {})
    }
  }
}

function failureForResponse(response: Response): ProviderRateLimits {
  if (response.status === 401 || response.status === 403) {
    return tokenPassFailure('Vercel rejected the API key', 'stale-token')
  }
  if (response.status === 429) {
    const retryAfterMs = parseUsageRetryAfterMs(response.headers.get('retry-after'))
    return tokenPassFailure('Vercel asked to slow down', 'rate-limited', {
      retryAtMs: retryAfterMs ? Date.now() + retryAfterMs : undefined
    })
  }
  return tokenPassFailure(`Vercel returned HTTP ${response.status}`, 'server')
}

export async function fetchTokenPassUsage(
  apiKey: string | null,
  signal?: AbortSignal
): Promise<ProviderRateLimits> {
  if (!apiKey) {
    return tokenPassFailure(null, 'missing-credentials', { status: 'unavailable' })
  }
  const timeout = AbortSignal.timeout(TOKEN_PASS_REQUEST_TIMEOUT_MS)
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
  let response: Response
  try {
    response = await getMainHttpClient().fetch(TOKEN_PASS_CREDITS_URL, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      redirect: 'error',
      credentials: 'omit',
      signal: requestSignal
    })
  } catch {
    return tokenPassFailure('Could not reach Vercel', 'network')
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    return failureForResponse(response)
  }
  let reading: ReturnType<typeof parseTokenPassPayload>
  try {
    reading = parseTokenPassPayload(
      await readFetchResponseJsonWithinLimit<unknown>(response, TOKEN_PASS_MAX_RESPONSE_BYTES)
    )
  } catch {
    return requestSignal.aborted
      ? tokenPassFailure('Could not reach Vercel', 'network')
      : tokenPassFailure('Vercel sent an unexpected answer', 'parse')
  }
  if (!reading) {
    return tokenPassFailure('Vercel sent an unexpected answer', 'parse')
  }
  if (reading === 'no-pass') {
    return tokenPassFailure('No active Token Pass for this key', 'no-subscription')
  }
  if (!reading.session && reading.planCredit?.remaining === null) {
    // As a failure, the last good reading stays on show for a while.
    return tokenPassFailure('Vercel cannot read the balance right now', 'server')
  }
  return {
    provider: 'token-pass',
    weekly: null,
    ...reading,
    updatedAt: Date.now(),
    error: null,
    status: 'ok',
    usageMetadata: { source: 'web', lastSuccessfulSource: 'web', credentialSource: 'api-key' }
  }
}
