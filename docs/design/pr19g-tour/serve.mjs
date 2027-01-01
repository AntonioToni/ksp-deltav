// Run from the repository root. Read only the local production build. Inject
// the study module into the response on this disposable loopback origin only.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { build } from 'vite'

const root = import.meta.dirname
const app = resolve(process.argv[2] || 'dist')
const outDir = resolve('node_modules/.tmp/welcome-study')
await build({
  configFile: false, publicDir: false, root,
  build: {
    outDir, emptyOutDir: true, target: 'es2023',
    rollupOptions: { input: resolve(root, 'shell.mjs'), output: { entryFileNames: 'welcome.js' } },
  },
})
const types = { '.js':'text/javascript', '.css':'text/css', '.woff':'font/woff', '.woff2':'font/woff2',
  '.html':'text/html', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp' }
const pages = new Set(['index','network-deployment','signals','timeline','bodies','commnet'])
await readFile(resolve(app, 'index.html'))
createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1)
  const page = name.replace(/(\.html|\/)$/, '') || 'index'
  const html = pages.has(page)
  let file
  if (html) file = resolve(app, page+'.html')
  else if (name === 'study') file = resolve(root, 'study.html')
  else if (/^(art\/[a-z0-9-]+\.webp|tour\.css)$/.test(name)) file = resolve(root, name)
  else if (/^lab\/(assets\/)?[\w-]+\.js$/.test(name)) file = resolve(outDir, name.slice(4))
  else if (/^(assets\/[\w.-]+\.(js|css|woff2?|png|webp|svg)|favicon\.svg)$/.test(name)) file = resolve(app, name)
  const content = file && await readFile(file).catch(() => null)
  if (!content) return res.writeHead(404).end()
  res.writeHead(200, {
    'Content-Type': types[extname(file)] || 'application/octet-stream',
    'Cache-Control': name.startsWith('art/') ? 'max-age=600' : 'no-store',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; frame-ancestors 'none'",
  })
  res.end(html ? content.toString().replace('<head>', '<head><script type="module" src="/lab/welcome.js"></script>') : content)
}).listen(4219, '127.0.0.1', () => console.log('http://127.0.0.1:4219/study'))
