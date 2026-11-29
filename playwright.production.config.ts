import { defineConfig } from '@playwright/test'
import baseConfig from './playwright.config'
import { resolveDeploymentContext } from './src/build/deployment'

const { basePath } = resolveDeploymentContext({ target: process.env.VITE_DEPLOY_TARGET, production: true })
const baseURL = `http://127.0.0.1:4175${basePath}`

export default defineConfig({
  ...baseConfig,
  metadata: { ...baseConfig.metadata, staticDeployment: true },
  use: {
    ...baseConfig.use,
    baseURL: baseURL,
  },
  webServer: {
    command: 'npm exec -- wrangler dev --ip 127.0.0.1 --port 4175 --local',
    url: baseURL,
    reuseExistingServer: false,
  },
})
