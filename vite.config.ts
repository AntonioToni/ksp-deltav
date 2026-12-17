import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { deploymentHeaders, deploymentHtml, deploymentRobots, resolveDeploymentContext, SECURITY_TXT, type DeploymentContext } from './src/build/deployment.ts'

import { routeIds, routes, resolveRoute } from './src/build/plannerRoutes.ts'

const htmlEntries: string[] = JSON.parse(readFileSync(new URL('./src/build/cloudflare-entries.json', import.meta.url), 'utf8'))

if (htmlEntries.length !== routeIds.length || routeIds.some(id => !htmlEntries.includes(routes[id].entry))) {
  throw new Error('Declare exactly one Cloudflare entry per planner route.')
}

const socialPreviewSource = new URL('./docs/assets/planner-preview.png', import.meta.url)

/** Publish the README artwork without keeping a second source image in public/. */
function socialPreview(): Plugin {
  return {
    name: 'planner-social-preview',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'social-preview.png',
        source: readFileSync(socialPreviewSource),
      })
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!['GET', 'HEAD'].includes(request.method ?? '')
          || request.url?.split('?', 1)[0] !== '/social-preview.png') return next()

        try {
          const image = readFileSync(socialPreviewSource)
          response.statusCode = 200
          response.setHeader('Content-Type', 'image/png')
          response.setHeader('Content-Length', image.byteLength)
          response.setHeader('Cache-Control', 'no-cache')
          response.end(request.method === 'HEAD' ? undefined : image)
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

function deploymentAssets(context: DeploymentContext): Plugin {
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routeIds.map(id => `<url><loc>${routes[id].canonical}</loc></url>`).join('')}</urlset>\n`
  return {
    name: 'planner-deployment-context',
    transformIndexHtml: { order: 'pre', handler: (html, entry) => deploymentHtml(html, context, entry.path) },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: deploymentRobots(context) })
      if (!context.isPreview) {
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap })
        this.emitFile({ type: 'asset', fileName: '.well-known/security.txt', source: SECURITY_TXT })
      }
      this.emitFile({ type: 'asset', fileName: '_headers', source: deploymentHeaders(context) })
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        // Match Workers' extensionless entries without an SPA fallback.
        const pathname = request.url?.split('?')[0]
        const id = pathname && resolveRoute(pathname)
        if (id && pathname !== routes[id].path) {
          response.writeHead(308, { Location: routes[id].path + request.url!.slice(pathname.length) })
          return response.end()
        }
        if (context.isPreview || request.url?.split('?')[0] !== '/sitemap.xml') return next()
        response.setHeader('Content-Type', 'application/xml; charset=UTF-8')
        response.end(request.method === 'HEAD' ? undefined : sitemap)
      })
    },
  }
}

// All builds use the root path. Preview builds supply a PR identity so indexing
// protections and storage isolation cannot be omitted from a preview artifact.
export default defineConfig(({ command, isPreview, mode }) => {
  const environment = loadEnv(mode, process.cwd(), 'VITE_')
  const context = resolveDeploymentContext({
    basePath: environment.VITE_BASE_PATH,
    target: environment.VITE_DEPLOY_TARGET,
    previewPRNumber: environment.VITE_PREVIEW_PR_NUMBER,
    production: command === 'build' || isPreview,
  })
  return {
    appType: 'mpa',
    plugins: [react(), socialPreview(), deploymentAssets(context)],
    base: context.basePath,
    build: { rolldownOptions: { input: htmlEntries.map(entry => fileURLToPath(new URL(entry, import.meta.url))) } },
  }
})
