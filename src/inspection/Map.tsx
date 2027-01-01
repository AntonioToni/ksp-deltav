import { useMemo, useState } from 'react'
import { BodyNavigationContext } from '../app/bodyNavigation'
import SignalOrbitMap from '../components/signals/SignalOrbitMap'
import type { Inspection } from './evaluate'
import './map.css'

interface Props {
  result: Inspection
  hop: number
  selectHop: (index: number) => void
}

export function InspectionMap({ result, hop, selectHop }: Props) {
  const [node, selectNode] = useState<string | null>(null)
  // Draw only the selected or attempted path. Even a failed forced chain
  // is the subject of this view, never a comparison. Unknown geometry
  // stays in the text details rather than drawing a zero-distance link.
  const scene = useMemo(() => ({
    ...result.scene,
    links: result.hops.filter(link => !link.unavailable).map(link => ({ ...link, alternative: false })),
  }), [result])
  const scope = result.hops[hop]?.scope
  function select(scope: number) {
    const index = result.hops.findIndex(link => link.scope === scope)
    if (index >= 0) selectHop(index)
  }
  return <div className="inspection-orbit">
    <BodyNavigationContext.Provider value={null}>
      <SignalOrbitMap scene={scene} unavailable="" rememberScopeCamera selection={node} onSelect={selectNode}
        scopeHop={scope ?? -1} directSelected={scope === -1} onHop={select} />
    </BodyNavigationContext.Provider>
  </div>
}
