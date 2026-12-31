import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['docs/design/pr19a-prototype/**/*.test.ts'] },
})
