import { test as base } from '@playwright/test'
import { resolveDeploymentContext } from '../../src/build/deployment.ts'

export { expect, type Locator, type Page } from '@playwright/test'

// Use only for journeys that start on Mission after the welcome tour.
// Native @playwright/test keeps first visits, incoming links and recovery clean.
export function returningPlayerState(baseURL: string | undefined) {
  if (!baseURL) throw new Error('A returning player needs an explicit test origin.')
  const { storagePrefix } = resolveDeploymentContext({ previewPRNumber: process.env.VITE_PREVIEW_PR_NUMBER })
  return {
    cookies: [],
    origins: [{
      origin: new URL(baseURL).origin,
      localStorage: [{ name: storagePrefix + 'ksp-deltav:welcome:v2', value: '1' }],
    }],
  }
}

// Playwright installs this once per context, including raw browser.newContext()
// in these tests. No init script rewrites the marker on navigation or reload.
export const test = base.extend({
  storageState: async ({ baseURL }, provide) => { await provide(returningPlayerState(baseURL)) },
})
