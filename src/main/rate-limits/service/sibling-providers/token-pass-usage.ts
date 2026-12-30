import { createHash } from 'node:crypto'
import type { ProviderRateLimits } from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { errorMessage } from '../../../../shared/errors/error-message'
import { providerDisabledUsageSnapshot } from '../disabled-usage-snapshot'
import {
  settleSiblingProviderFetch,
  settleSiblingProviderResult,
  type SettledProviderResult
} from '../service-sibling-provider-result'
import type { TokenPassApiKeyResolver } from '../service-types'
import { pendingOrDisabledSnapshot, type SiblingProviderHost } from './sibling-provider-host'
import { UsageConfigGeneration } from './usage-config-generation'

type TokenPassRead = {
  settled: SettledProviderResult
  generation: number
  configChanged: boolean
  previous: ProviderRateLimits | null
}

type TokenPassTask = {
  promise: Promise<TokenPassRead | null>
  abort: () => void
  /** Puts the earlier reading back when a stopped cycle left the slot loading. */
  restore: () => void
  resolve: (read: TokenPassRead | null) => ProviderRateLimits | null
}

/** Vercel can send a 5-hour window without a balance; the last balance of this month still holds then. */
function withKnownBalance(
  reading: ProviderRateLimits,
  previous: ProviderRateLimits | null
): ProviderRateLimits {
  const known = previous?.planCredit
  if (
    reading.planCredit?.remaining !== null ||
    !known ||
    known.remaining === null ||
    known.resetsAt !== reading.planCredit.resetsAt ||
    (known.resetsAt !== null && known.resetsAt <= Date.now())
  ) {
    return reading
  }
  return { ...reading, planCredit: known, monthly: previous?.monthly ?? null }
}

export class TokenPassUsage {
  apiKeyResolver: TokenPassApiKeyResolver | null = null
  private readonly generation = new UsageConfigGeneration()

  constructor(
    private readonly host: Pick<
      SiblingProviderHost,
      | 'applyStalePolicy'
      | 'currentState'
      | 'isProviderUsageEnabled'
      | 'providerUsageAbortSignal'
      | 'providerUsageGate'
      | 'trackActiveFailureStreak'
      | 'updateState'
      | 'withFetchingStatus'
    >
  ) {}

  invalidateCredentialState(): void {
    this.host.providerUsageGate.clearSuspendedReading('token-pass')
    this.generation.invalidate()
    this.apply(pendingOrDisabledSnapshot(this.host, 'token-pass'))
  }

  /** Starts Token Pass's part of a full cycle; the cycle applies what `resolve` returns. */
  start(signal: AbortSignal, options?: { force?: boolean }): TokenPassTask {
    const providerSignal = this.host.providerUsageAbortSignal('token-pass')
    const cycle = new AbortController()
    const previous = this.host.currentState().tokenPass
    const enabled = this.host.isProviderUsageEnabled('token-pass')
    if (!enabled) {
      const disabled = providerDisabledUsageSnapshot('token-pass')
      if (disabled !== previous) {
        this.apply(disabled)
      }
    }
    let loading: { generation: number; before: ProviderRateLimits | null } | null = null
    const holdUntil = options?.force ? undefined : previous?.usageMetadata?.retryAtMs
    return {
      promise: enabled
        ? this.read(AbortSignal.any([signal, providerSignal, cycle.signal]), holdUntil, (read) => {
            loading = read
          })
        : Promise.resolve(null),
      abort: () => cycle.abort(),
      restore: () => {
        if (
          loading?.generation === this.generation.current &&
          this.host.currentState().tokenPass?.status === 'fetching'
        ) {
          this.apply(loading.before)
        }
      },
      resolve: (read) => {
        if (!this.host.isProviderUsageEnabled('token-pass')) {
          return providerDisabledUsageSnapshot('token-pass')
        }
        return read && !providerSignal.aborted && read.generation === this.generation.current
          ? this.settle(read)
          : this.host.currentState().tokenPass
      }
    }
  }

  async runCycle(signal: AbortSignal, options?: { force?: boolean }): Promise<void> {
    const providerSignal = this.host.providerUsageAbortSignal('token-pass')
    const cancelled = (): boolean =>
      signal.aborted ||
      (!options?.force &&
        (providerSignal.aborted || !this.host.isProviderUsageEnabled('token-pass')))
    if (cancelled()) {
      return
    }
    const read = await this.read(
      options?.force ? signal : AbortSignal.any([signal, providerSignal])
    )
    if (read && !cancelled() && read.generation === this.generation.current) {
      this.apply(this.settle(read))
    }
  }

  private async read(
    signal: AbortSignal,
    holdUntil?: number,
    onLoading?: (read: { generation: number; before: ProviderRateLimits | null }) => void
  ): Promise<TokenPassRead | null> {
    const generationAtStart = this.generation.current
    const key = await this.resolveApiKey()
    if (signal.aborted || generationAtStart !== this.generation.current) {
      return null
    }
    const configHash = key.apiKey
      ? createHash('sha256').update(key.apiKey).digest('hex')
      : (key.error ?? '')
    const keyChanged = configHash !== this.generation.lastConfigHash
    // A Retry-After belongs to the key it was sent for.
    if (!keyChanged && holdUntil && Date.now() < holdUntil) {
      return null
    }
    const configChanged = this.generation.advance(configHash)
    const generation = this.generation.current
    const previous = this.host.currentState().tokenPass
    const before = configChanged ? null : previous
    onLoading?.({ generation, before })
    this.apply(this.host.withFetchingStatus(before, 'token-pass'))
    const settled = await settleSiblingProviderFetch(
      import('../../providers/token-pass/token-pass-fetcher').then(
        ({ fetchTokenPassUsage, tokenPassFailure }) =>
          key.error
            ? tokenPassFailure(key.error, 'keychain-unavailable')
            : fetchTokenPassUsage(key.apiKey, signal)
      )
    )
    return { settled, generation, configChanged, previous }
  }

  private async resolveApiKey(): Promise<{ apiKey: string | null; error: string | null }> {
    try {
      return { apiKey: (await this.apiKeyResolver?.()) ?? null, error: null }
    } catch (error) {
      return { apiKey: null, error: errorMessage(error) }
    }
  }

  private settle({ settled, configChanged, previous }: TokenPassRead): ProviderRateLimits {
    const reading = settleSiblingProviderResult('token-pass', settled)
    this.host.trackActiveFailureStreak('token-pass', reading)
    const kind = reading.usageMetadata?.failureKind
    // Vercel's own "no pass" or "wrong key" is an answer, so older numbers must not stay beside it.
    const isAnswer = kind === 'no-subscription' || kind === 'stale-token'
    if (configChanged || isAnswer) {
      return reading
    }
    return this.host.applyStalePolicy(withKnownBalance(reading, previous), previous)
  }

  private apply(tokenPass: ProviderRateLimits | null): void {
    this.host.updateState({ ...this.host.currentState(), tokenPass })
  }
}
