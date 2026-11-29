import { spawnSync } from 'node:child_process'
import { browserFilters } from './regression-plan.mjs'

const { REGRESSION_MODE: mode, REGRESSION_SPECS: specs, REGRESSION_PROJECT: project, REGRESSION_SHARD: shard } = process.env
const filters = browserFilters(mode, JSON.parse(specs))
if (!['desktop', 'mobile'].includes(project)
  || !(mode === 'full' ? ['1/2', '2/2'] : ['1/1']).includes(shard)) {
  throw new Error('Invalid browser regression project or shard.')
}
const result = spawnSync('npx', [
  '--no-install', 'playwright', 'test', '--config=playwright.production.config.ts',
  `--project=${project}`, `--shard=${shard}`, ...filters,
], { stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
