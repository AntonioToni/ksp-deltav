// Fixed synthetic Stock snapshot for the released-core server. No game inputs.
import { build } from 'esbuild'
import { writeFileSync } from 'node:fs'
const result = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    import { stockPack } from '../../src/data/stock'
    import { getSignalOrbitalCatalog } from '../../src/data/signalOrbitalCatalog'
    import { orbitalPositionAtUT as position, subtractVectors } from '../../src/utils/orbitalGeometry'
    const { bodies } = getSignalOrbitalCatalog(stockPack)
    const name = id => id === 'stock:kerbol' ? 'Sun' : bodies.find(b => b.id === id)?.name
    const zero = { x: 0, y: 0, z: 0 }
    export default bodies.map(b => ({
      name: name(b.id), parent: name(b.parentBodyId), radius: b.radiusM, mu: b.gravitationalParameter,
      orbit: b.orbit, p: b.orbit ? position(b.orbit, -.25) : zero,
      v: b.orbit ? subtractVectors(position(b.orbit, .25), position(b.orbit, -.75)) : zero,
    }))
  ` }, format: 'esm', bundle: true, write: false, platform: 'node',
})
const data = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
writeFileSync(new URL('./stock.json', import.meta.url), JSON.stringify(data.default))
