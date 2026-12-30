import { useEffect, useMemo, useState } from 'react'
import type { Translate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import type { AppState } from '@/store/types'
import {
  getProviderChecksOutcome,
  type CheckPresentationOutcome
} from '#shared/source-control/checks/provider-check-summary'
import type { HostedReviewState } from '#shared/source-control/hosted-review/hosted-review-contracts'
import type { SidebarThread } from '../threads/thread-record'
import {
  getWorktreeCardReviewCacheKeys,
  resolveWorktreeCardReview
} from '../workspace-card/review/worktree-card-review-resolution'
import { installWorktreeVisibleRefreshVisibilityListener } from '../worktree-list/viewport/use-visible-review-refresh'
import type { BloodLook } from './blood-look'
import type { BloodControl } from './blood-paint'

/** Clear of built-in icons (1..29) and bots' pictures (1000+). */
const FIRST_REVIEW_PICTURE = 500
const ICON_PX = 42

type ReviewGlyph = 'pr' | 'merge' | 'closed' | 'draft'

const STROKE_BODIES: Record<Exclude<ReviewGlyph, 'pr'>, string> = {
  merge:
    '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
  closed:
    '<circle cx="6" cy="6" r="3"/><path d="M6 9v12"/><path d="m21 3-6 6"/><path d="m21 9-6-6"/><path d="M18 11.5V15"/><circle cx="18" cy="18" r="3"/>',
  draft:
    '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M18 6V5"/><path d="M18 11v-1"/><line x1="6" x2="6" y1="9" y2="21"/>'
}

const PR_PATH =
  'M7.177 3.073L9.573.677A.25.25 0 0110 .854v4.792a.25.25 0 01-.427.177L7.177 3.427a.25.25 0 010-.354zM3.75 2.5a.75.75 0 100 1.5.75.75 0 000-1.5zm-2.25.75a2.25 2.25 0 113 2.122v5.256a2.25 2.25 0 11-1.5 0V5.372A2.25 2.25 0 011.5 3.25zM11 2.5h-1V4h1a1.5 1.5 0 011.5 1.5v5.628a2.25 2.25 0 101.5 0V5.5A3 3 0 0011 2.5zm1 10.25a.75.75 0 111.5 0 .75.75 0 01-1.5 0zM3.75 12a.75.75 0 100 1.5.75.75 0 000-1.5z'

const mutedCss = (rgba: number, alpha: number): string =>
  `rgb(${(rgba >>> 24) & 255} ${(rgba >>> 16) & 255} ${(rgba >>> 8) & 255} / ${((rgba & 255) / 255) * alpha})`

/** Matches getReviewIconTone in review-state-presentation.ts. */
function reviewColor(
  state: HostedReviewState | undefined,
  checks: CheckPresentationOutcome | undefined,
  look: BloodLook
): string {
  const { dark } = look
  const muted = mutedCss(look.colors.muted, dark ? 0.75 : 0.8)
  if (checks === 'failure') {
    return dark ? 'rgb(251 113 133 / 0.9)' : 'rgb(225 29 72 / 0.9)'
  }
  if (checks === 'pending') {
    return dark ? 'rgb(245 158 11 / 0.85)' : 'rgb(180 83 9 / 0.9)'
  }
  if (checks === 'success') {
    return dark ? 'rgb(16 185 129 / 0.8)' : 'rgb(5 150 105)'
  }
  if (checks === 'cancelled') {
    return muted
  }
  if (state === 'merged') {
    return dark ? 'rgb(192 132 252 / 0.8)' : 'rgb(147 51 234 / 0.7)'
  }
  if (state === 'open') {
    return dark ? 'rgb(16 185 129 / 0.8)' : 'rgb(5 150 105)'
  }
  return muted
}

function reviewSvg(glyph: ReviewGlyph, color: string): string {
  if (glyph === 'pr') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_PX}" height="${ICON_PX}" viewBox="0 0 16 16" fill="${color}"><path fill-rule="evenodd" d="${PR_PATH}"/></svg>`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_PX}" height="${ICON_PX}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${STROKE_BODIES[glyph]}</svg>`
}

const byKey = new Map<string, number>()
const byId = new Map<number, HTMLImageElement>()
let nextPictureId = FIRST_REVIEW_PICTURE

function reviewPictureId(glyph: ReviewGlyph, color: string): number {
  const key = `${glyph}:${color}`
  const existing = byKey.get(key)
  if (existing !== undefined) {
    return existing
  }
  const id = nextPictureId++
  const image = new Image()
  image.src = `data:image/svg+xml,${encodeURIComponent(reviewSvg(glyph, color))}`
  byKey.set(key, id)
  byId.set(id, image)
  return id
}

export type ReviewCaches = {
  hostedReviewCache: AppState['hostedReviewCache']
  prCache: AppState['prCache']
}

/** Picture ID for a thread's pull-request mark, or 0 when none applies. */
export function resolveBloodReviewId(
  thread: SidebarThread,
  caches: ReviewCaches,
  look: BloodLook,
  t: Translate
): number {
  const { repo, worktree } = thread
  if (!repo || !worktree.branch) {
    return 0
  }
  const keys = getWorktreeCardReviewCacheKeys(worktree, repo, null)
  const { prDisplay } = resolveWorktreeCardReview(
    worktree,
    caches.hostedReviewCache[keys.hostedReviewCacheKey],
    caches.prCache[keys.prCacheKey],
    t
  )
  if (!prDisplay) {
    return 0
  }
  const glyph: ReviewGlyph =
    prDisplay.state === 'merged'
      ? 'merge'
      : prDisplay.state === 'closed'
        ? 'closed'
        : prDisplay.state === 'draft'
          ? 'draft'
          : prDisplay.provider === 'gitlab'
            ? 'merge'
            : 'pr'
  const checks =
    (prDisplay.state && prDisplay.state !== 'open') ||
    (!prDisplay.state && prDisplay.status === 'success')
      ? undefined
      : prDisplay.status
        ? getProviderChecksOutcome(prDisplay.checksSummary, prDisplay.status)
        : undefined
  return reviewPictureId(glyph, reviewColor(prDisplay.state, checks, look))
}

const NO_PICTURES: ReadonlyMap<number, CanvasImageSource> = new Map()

/** Loads the review-icon images referenced by the current feed and triggers a repaint when ready. */
export function useBloodReviewPictures(
  ids: readonly number[]
): ReadonlyMap<number, CanvasImageSource> {
  const [loaded, setLoaded] = useState(0)
  useEffect(() => {
    const pending: HTMLImageElement[] = []
    const onLoad = (): void => setLoaded((n) => n + 1)
    for (const id of ids) {
      const image = byId.get(id)
      if (image && !image.complete) {
        image.addEventListener('load', onLoad, { once: true })
        pending.push(image)
      }
    }
    return () => {
      for (const image of pending) {
        image.removeEventListener('load', onLoad)
      }
    }
  }, [ids])

  return useMemo(() => {
    if (ids.length === 0) {
      return NO_PICTURES
    }
    const pictures = new Map<number, CanvasImageSource>()
    for (const id of ids) {
      const image = byId.get(id)
      if (image && (loaded >= 0 ? image.complete : false)) {
        pictures.set(id, image)
      }
    }
    return pictures
  }, [ids, loaded])
}

/** Keeps pull requests of the visible Blood thread rows fresh, matching useVisibleThreadReviews. */
export function useBloodVisibleReviews(
  enabled: boolean,
  controls: readonly BloodControl[],
  threads: readonly (SidebarThread | null)[]
): void {
  useEffect(() => {
    const publish = appStoreActions.setVisibleReviewCardWorktreeIds
    if (!enabled) {
      publish([])
      return undefined
    }
    const update = (): void => {
      if (document.visibilityState !== 'visible') {
        publish([])
        return
      }
      const ids = new Set<string>()
      for (const control of controls) {
        if (control.row?.kind !== 'thread') {
          continue
        }
        const thread = threads[control.row.at]
        if (thread?.repo && thread.worktree.branch) {
          ids.add(thread.worktree.id)
        }
      }
      publish([...ids])
    }
    update()
    return installWorktreeVisibleRefreshVisibilityListener(update)
  }, [enabled, controls, threads])

  useEffect(() => () => appStoreActions.setVisibleReviewCardWorktreeIds([]), [])
}
