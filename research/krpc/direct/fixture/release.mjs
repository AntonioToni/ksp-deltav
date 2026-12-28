// Independent numerical transcription from KSPTOT bodies.ini and the
// checksum-verified OPM and Kcalbeloh archives (see PR14_KRPC_BENCHMARKS).
// No imports from the planner or provider. Columns are runtime name, parent,
// radius (m), GM (SI), a (m), e, i/Ω/ω (deg), M (rad), epoch and override (s).
// Efil uses the degree setter, Kcalbeloh the unshifted epoch and both WHs
// inherit Minmus phase. Synthetic conditions, not claims about a live game.
import data from './release.json' with { type: 'json' }

export const target = 'opm+kcalbeloh:0.1:wh'
export const profiles = ['stock', 'opm'].flatMap(base => [base,
  ...[1, 0.1].flatMap(factor => ['wh', 'no-wh'].map(wh => base + '+kcalbeloh:' + factor + ':' + wh)),
])

export function releaseBodies(system) {
  if (!profiles.includes(system)) throw new RangeError('Unknown fixture')
  const opm = system.startsWith('opm')
  const [, factor, wh] = system.split(':')
  const rows = new Map([...data.stock, ...opm ? data.opm : [], ...factor ? data.kcal : [],
    ...wh === 'wh' ? data.wh : []].map(row => [row[0], row.slice()]))
  if (factor) {
    rows.set('Sun', ['Sun', null, 63245400, 1.75654591319326e28 * 6.67408e-11])
    rows.get('Kcalbeloh')[4] *= Number(factor)
    if (opm && wh === 'wh') rows.get('WH3141A')[1] = 'Sarnus'
  }
  return [...rows.values()].map(([name, parent, radiusM, gravitationalParameter, semiMajorAxisM,
    eccentricity, inclinationDeg, longitudeAscendingNodeDeg, argumentOfPeriapsisDeg, meanAnomalyAtEpochRad,
    epochS, period]) => ({
    name, id: 'test-' + name, parentId: parent && 'test-' + parent, radiusM, gravitationalParameter,
    orbit: parent ? { semiMajorAxisM, eccentricity, inclinationDeg, longitudeAscendingNodeDeg,
      argumentOfPeriapsisDeg, meanAnomalyAtEpochRad, epochS,
      periodS: period ?? 2 * Math.PI * Math.sqrt(semiMajorAxisM ** 3 / rows.get(parent)[3]) } : undefined,
  }))
}
