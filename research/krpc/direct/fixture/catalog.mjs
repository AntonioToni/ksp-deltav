// Synthetic service input. The core owns an independent Kepler solver.
// This generated, ignored file contains no game data or runtime measurements.
import { writeFileSync } from 'node:fs'
import { profiles, releaseBodies } from './release.mjs'

const models = Object.fromEntries(profiles.map(profile => [profile, releaseBodies(profile).map(row => ({
  name: row.name, parent: row.parentId?.slice(5), radius: row.radiusM, mu: row.gravitationalParameter, orbit: row.orbit,
}))]))
writeFileSync(new URL('./stock.json', import.meta.url), JSON.stringify(models))
