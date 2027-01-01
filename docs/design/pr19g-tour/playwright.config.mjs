import { defineConfig } from '@playwright/test'
import base from '../../../playwright.config.ts'

export default defineConfig({
  ...base, testDir: '.', testMatch: 'walk.mjs', webServer: undefined,
  use: { ...base.use, baseURL: 'http://127.0.0.1:4219' },
})
