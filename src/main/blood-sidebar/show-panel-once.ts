import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import type { Store } from '../persistence/loading-store/store'

/** Closing the first copy's separate sidebar window saved the sidebar as hidden, which the panel would inherit. */
export function showBloodPanelOnce(store: Pick<Store, 'updateUI'>): void {
  const shown = join(app.getPath('userData'), 'blood-panel-shown')
  if (!process.env.ORCA_BLOOD_COPY || existsSync(shown)) {
    return
  }
  try {
    store.updateUI({ sidebarOpen: true })
    writeFileSync(shown, '')
  } catch (error) {
    console.warn('[blood-sidebar] could not show the panel', error)
  }
}
