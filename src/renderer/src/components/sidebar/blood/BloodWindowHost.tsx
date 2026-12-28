import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { BloodWindowNews } from '#shared/blood-sidebar/blood-sidebar-window'
import { unifiedSidebarView, type UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import { useThreadListShortcuts } from '../threads/unified/use-thread-list-shortcuts'
import {
  useUnifiedThreads,
  type UnifiedThreadActions
} from '../threads/unified/unified-threads-store'
import { BLOOD_TOLD } from './blood-surface'
import { threadMenu, viewMenu, type BloodMenuEntry } from './blood-window-menus'
import { useBloodRows } from './use-blood-rows'

/** One failure starts it again; a second within this time leaves the sidebar in the Orca window. */
const AGAIN_MS = 60_000

/** Runs the Blood sidebar in its own window while mounted. Draws nothing here. */
export default function BloodWindowHost(): React.JSX.Element | null {
  const t = useTranslate()
  const actions = useUnifiedThreads((state) => state.actions)
  const settings = useAppStoreKey('settings')
  const view = useMemo(() => unifiedSidebarView(settings), [settings])
  const inWindow = useAppStoreKey('bloodSidebarInWindow')
  const [start, setStart] = useState(0)
  const onTold = useRef<(news: Extract<BloodWindowNews, { kind: 'told' }>) => void>(() => {})

  useEffect(() => {
    let live = true
    let failedAt = -Infinity
    const open = (): void => {
      void window.api.bloodSidebar.open().then((opened) => {
        if (live) {
          appStoreActions.setBloodSidebarInWindow(opened)
        }
      })
    }
    const stop = window.api.bloodSidebar.onNews((news) => {
      if (news.kind === 'told') {
        onTold.current(news)
        return
      }
      if (news.kind === 'closed') {
        // The sidebar button in the title bar shows it again, like any closed sidebar.
        appStoreActions.setSidebarOpen(false)
        toast(t('sidebar.blood.closed', 'Sidebar window closed'), {
          description: t(
            'sidebar.blood.closedHint',
            'The sidebar button at the top left brings it back.'
          ),
          action: {
            label: t('sidebar.blood.showAgain', 'Show again'),
            onClick: () => appStoreActions.setSidebarOpen(true)
          }
        })
        return
      }
      const now = performance.now()
      if (now - failedAt > AGAIN_MS) {
        failedAt = now
        open()
        return
      }
      appStoreActions.setBloodSidebarInWindow(false)
      toast.error(t('sidebar.blood.failed', 'The sidebar window stopped'), {
        description: t('sidebar.blood.failedHint', 'The sidebar is back in this window.'),
        action: {
          label: t('sidebar.blood.openAgain', 'Open it again'),
          onClick: () => setStart((times) => times + 1)
        }
      })
    })
    open()
    return () => {
      live = false
      stop()
      appStoreActions.setBloodSidebarInWindow(false)
      void window.api.bloodSidebar.close()
    }
  }, [t, start])

  return inWindow && actions && view ? (
    <BloodWindowFeed actions={actions} view={view} onTold={onTold} />
  ) : null
}

function BloodWindowFeed({
  actions,
  view,
  onTold
}: {
  actions: UnifiedThreadActions
  view: UnifiedSidebarView
  onTold: React.RefObject<(news: Extract<BloodWindowNews, { kind: 'told' }>) => void>
}): null {
  const t = useTranslate()
  const { shown, steppable, frontKey, answer } = useBloodRows(actions, view)
  const menu = useRef<BloodMenuEntry[]>([])
  const sent = useRef('')
  useThreadListShortcuts({
    scroller: null,
    threads: steppable,
    selectedKey: frontKey,
    open: actions.open
  })

  useEffect(() => {
    const feed = JSON.stringify({ kind: 'feed', ...shown.feed })
    if (feed !== sent.current) {
      sent.current = feed
      void window.api.bloodSidebar.feed(feed)
    }
  }, [shown])

  useEffect(() => {
    const show = (items: BloodMenuEntry[], x: number, y: number): void => {
      menu.current = items
      void window.api.bloodSidebar.menu({
        x,
        y,
        items: items.map(({ pick: _pick, asks: _asks, ...line }) => line)
      })
    }
    onTold.current = ({ what, at, x, y }) => {
      const thread = shown.threads[at]
      if (what === BLOOD_TOLD.rowMenu) {
        if (thread) {
          show(threadMenu(thread, shown.feed.threads[at].done, actions, t), x, y)
        }
      } else if (what === BLOOD_TOLD.filter) {
        show(viewMenu(view, t), 1000, 96)
      } else if (what === BLOOD_TOLD.pick) {
        const line = menu.current[at]
        if (line?.asks) {
          void window.api.bloodSidebar.reveal()
        }
        line?.pick?.()
      } else {
        answer({ what, at })
      }
    }
    return () => {
      onTold.current = () => {}
    }
  })
  return null
}
