import { pathToFileURL } from 'node:url'
import { browserFilters } from './regression-plan.mjs'

const firstShards = ['desktop_1', 'mobile_1']
const secondShards = ['desktop_2', 'mobile_2']

export function requireRegression(needs) {
  const build = needs.build
  if (build?.result !== 'success' || !/^[1-9]\d*$/.test(build.outputs?.artifact ?? '')) {
    throw new Error('Expected a successful build with an artifact ID.')
  }
  const { mode, specs } = build.outputs
  browserFilters(mode, JSON.parse(specs))
  for (const shard of [...firstShards, ...secondShards]) {
    const expected = mode === 'full' || firstShards.includes(shard) ? 'success' : 'skipped'
    if (needs[shard]?.result !== expected) {
      throw new Error(`${shard}: expected ${expected}, got ${needs[shard]?.result ?? 'missing'}.`)
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  requireRegression(JSON.parse(process.env.REGRESSION_NEEDS))
  console.log('All required browser shards passed.')
}
