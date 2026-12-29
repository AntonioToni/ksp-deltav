import { fileURLToPath } from 'node:url'
import { build } from 'vite'

// Injected on a Playwright-fulfilled blank document. Neither build ships a fixture route.
export async function buildCampaignFixture(preview = '') {
  const result = await build({
    configFile: false, logLevel: 'silent',
    define: {
      'import.meta.env.VITE_DEPLOY_TARGET': JSON.stringify('cloudflare'),
      'import.meta.env.VITE_PREVIEW_PR_NUMBER': JSON.stringify(preview),
    },
    build: { write: false, lib: {
      entry: fileURLToPath(new URL('./campaignHarness.ts', import.meta.url)), name: 'CampaignFixture', formats: ['iife'],
    } },
  })
  const output = Array.isArray(result) ? result[0] : result
  const chunk = output && 'output' in output && output.output.find(file => file.type === 'chunk')
  if (!chunk || chunk.type !== 'chunk') throw new Error('Campaign test entry is missing.')
  return chunk.code
}
