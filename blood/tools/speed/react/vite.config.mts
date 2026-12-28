// Production build of the speed test's React side, with the same plugins as Orca's own renderer.
//   pnpm exec vite build --config blood/tools/speed/react/vite.config.mts --outDir DIR
import { resolve } from 'node:path'
import { mergeConfig } from 'vite'
import webConfig from '../../../../config/vite.web.config.ts'

const here = resolve('blood/tools/speed/react')
export default mergeConfig(webConfig, {
  root: here,
  cacheDir: resolve('.cache/vite/speed'),
  tsconfig: resolve('config/tsconfig.web.json'),
  build: {
    rollupOptions: {
      input: { index: resolve(here, 'index.html'), empty: resolve(here, 'empty.html') }
    }
  }
})
