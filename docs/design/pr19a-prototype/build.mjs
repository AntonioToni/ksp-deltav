import react from '@vitejs/plugin-react'
// Run from the repository root. No app entry, server plugin, or deployment target.
import { build } from 'vite'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const output = resolve('node_modules/.tmp/mission-study')
const replace = (code, before, after) => {
  if (code.split(before).length !== 2) throw Error('Review adapter against current base: ' + before)
  return code.replace(before, after)
}

await build({
  configFile: false, root, define: { ISOLATED_STUDY: 'true' }, publicDir: resolve('public'),
  plugins: [react(), {
    name: 'study-only-adapters',
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/src/timeline/Workspace.tsx')) {
        code = replace(code, "from './session'", "from '../../docs/design/pr19a-prototype/session'")
        code = replace(code, "import { download } from './backup'", "const download = async () => 'Export unavailable in this study.'")
        return replace(code, '<h2>{current.title}</h2>', `<h2>{current.title}</h2>
          <button className="primary" onClick={() => window.dispatchEvent(new CustomEvent('study-event', {detail:current.id}))}>
            Inspect Signals
          </button>`)
      }
      if (id.endsWith('/src/utils/relayMode.ts')) return code.replaceAll('window.localStorage', 'undefined')
      if (id.endsWith('/src/build/runtime.ts')) return replace(code, 'deployment.storagePrefix', '"study-only:"')
      if (id.endsWith('/src/app/WorkspaceNavigation.tsx')) {
        return replace(code, '{...routeLink(id, suffix)}', 'href={"#" + id} data-workspace={id}')
      }
    },
  }],
  build: { outDir: output, emptyOutDir: false, target: 'es2023' },
})
