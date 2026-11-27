import { defineConfig } from '@playwright/test'
import baseConfig from './playwright.config'
import { resolveDeploymentContext } from './src/build/deployment'

const { basePath, target } = resolveDeploymentContext({ target: process.env.VITE_DEPLOY_TARGET, production: true })
const baseURL = `http://127.0.0.1:4175${basePath}`

export default defineConfig({
  ...baseConfig,
  metadata: { ...baseConfig.metadata, pagesDeployment: true },
  use: {
    ...baseConfig.use,
    baseURL: baseURL,
  },
  webServer: {
    command: target === 'cloudflare' ? 'npm exec -- wrangler dev --ip 127.0.0.1 --port 4175 --local'
      : 'npm run preview -- --host 127.0.0.1 --port 4175 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
})
