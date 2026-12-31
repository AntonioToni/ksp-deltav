import { createServer } from 'vite'

const server = await createServer({
  configFile: false, publicDir: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

function measure(label, operation) {
  function sample() {
    const start = performance.now()
    operation()
    return performance.now() - start
  }
  const first = sample()
  const warm = Array.from({ length: 50 }, sample).sort((a, b) => a - b)
  const median = (warm[24] + warm[25]) / 2
  console.log(label, ...[first, median, warm[47]].map(value => value.toFixed(4)))
}

try {
  const load = path => server.ssrLoadModule('/' + path + '.ts')
  const route = 'docs/design/pr19a-prototype/route/'
  const { derive } = await load(route + 'checklist')
  const { dunaMission, dunaInput, releases, anchorUT, applyChecklist, checklist } = await load(route + 'index')
  const { calculateRelayPlan } = await load('src/utils/relay')
  const { createCampaign, changeCampaign } = await load('src/campaign/model')
  const { captureSystem } = await load('src/campaign/system')
  const { encodeBackup } = await load('src/campaign/backup')
  const system = await captureSystem('stock')
  console.log('Elapsed ms per operation · first, warm median, warm p95')
  measure('Route + graph + proposals', () => derive(dunaMission))
  measure('Deployment engine', () => calculateRelayPlan(dunaInput))
  for (const [lanes, count] of [[5, 9], [20, 1900]]) {
    let base = createCampaign('Red Horizon', system)
    for (let i = 0; i < lanes; i++) base = changeCampaign(base, { type: 'add-mission', title: 'Mission ' + i })
    for (let i = 0; i < count; i++) {
      base.missions[i % lanes].events.push({
        id: crypto.randomUUID(), revision: crypto.randomUUID(), title: 'Antenna check',
        intervention: true, status: 'planned', priority: 'normal', notes: '', provenance: { kind: 'manual' },
        utS: anchorUT - 120 + 180 * i, durationS: 30,
      })
    }
    encodeBackup(base)
    const existing = base.missions.flatMap(m => m.events.map(e => ({ ...e, missionId: m.id })))
    measure('Release review ' + count, () => releases(anchorUT, 'kerbin', 300, dunaInput, existing))
    measure('Stage 10 events ' + count, () => applyChecklist(base, base.missions[0].id, undefined, checklist))
  }
} finally {
  await server.close()
}
