import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'
import baseConfig from './playwright.config'
import { resolveDeploymentContext } from './src/build/deployment'

// Use the same environment for the build and this command. This tests the
// emitted root site under local Wrangler or its verified native preview origin.
const { basePath, isPreview } = resolveDeploymentContext({
  basePath: process.env.VITE_BASE_PATH,
  target: process.env.VITE_DEPLOY_TARGET,
  previewPRNumber: process.env.VITE_PREVIEW_PR_NUMBER,
  production: true,
})
const local = `http://127.0.0.1:4176${basePath}`
const hosted = process.env.CLOUDFLARE_PREVIEW_URL ? new URL(process.env.CLOUDFLARE_PREVIEW_URL) : null
if (hosted && (!isPreview || hosted.protocol !== 'https:' || !hosted.hostname.endsWith('.workers.dev')
  || hosted.pathname !== '/' || hosted.username || hosted.password || hosted.port || hosted.search || hosted.hash)) throw new Error('Expected a native Cloudflare preview origin.')
const baseURL = hosted?.href ?? local
const entries: Record<string, string> = JSON.parse(readFileSync('.github/scripts/cloudflare-routes.json', 'utf8'))
const hasWorkspaces = Object.entries(entries).some(([entry, route]) =>
  route !== '/' && route !== '/commnet' && existsSync(`dist/${entry}`))

export default defineConfig({
  ...baseConfig,
  metadata: { ...baseConfig.metadata, staticDeployment: true },
  // The legacy suite also exercises v1 UI interactions. Workspace previews
  // use the direct-load and isolation contracts for every validated entry.
  testMatch: ['**/deployment-routes.spec.ts', ...(hasWorkspaces ? [] : ['**/preview-deployment.spec.ts', '**/commnet-route.spec.ts'])],
  use: { ...baseConfig.use, baseURL },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, defaultBrowserType: 'chromium' } },
  ],
  webServer: hosted ? undefined : {
    command: 'npm exec -- wrangler dev --ip 127.0.0.1 --port 4176 --local',
    url: baseURL,
    reuseExistingServer: false,
  },
})
