import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

export async function buildPlanningFixture(mode: 'production' | 'development' = 'production') {
  const result = await build({
    configFile: false, logLevel: 'silent', plugins: [react()],
    define: {
      'process.env.NODE_ENV': JSON.stringify(mode),
      'import.meta.env.VITE_DEPLOY_TARGET': JSON.stringify('cloudflare'),
    },
    build: { write: false, lib: {
      entry: fileURLToPath(new URL('./planningWorkspace.tsx', import.meta.url)), name: 'PlanningFixture', formats: ['iife'],
    } },
  })
  const output = (Array.isArray(result) ? result[0] : result)
  if (!output || !('output' in output)) throw new Error('Planning test bundle is missing.')
  const chunk = output.output.find(file => file.type === 'chunk')
  if (!chunk || chunk.type !== 'chunk') throw new Error('Planning test entry is missing.')
  return chunk.code
}
