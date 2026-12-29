import { useContext, useLayoutEffect, useMemo, useSyncExternalStore } from 'react'
import { BodyNavigationContext, type BodyView } from '../app/bodyNavigation'
import BodyReader from '../components/bodies/BodyReader'
import BodyInspection from '../components/bodies/BodyInspection'
import { createBodyLibrary, type BodyLibrary } from '../data/bodyLibrary'
import { planetPacks } from '../data/planetPacks'
import type { PlanningStore } from '../planning/store'
import type { PlanetPack } from '../types/planner'

const libraries = new WeakMap<PlanetPack, BodyLibrary>()

function libraryFor(pack: PlanetPack) {
  let index = libraries.get(pack)
  if (!index) {
    index = createBodyLibrary(pack)
    libraries.set(pack, index)
  }
  return index
}

function start(library: BodyLibrary, requested?: string): BodyView {
  const id = requested && library.byId.has(requested) ? requested : null
  return {
    id, query: '', pane: 'reader', treeTop: 0, hitsTop: 0, readerTop: 0,
    expanded: id ? [...library.ancestors(id).map(body => body.id), id] : library.roots.map(body => body.id),
    unavailable: requested !== undefined && !id,
  }
}

function initialView(library: BodyLibrary, stale: boolean) {
  if (stale) return {
    ...start(library), pane: 'list' as const, unavailable: true,
    notice: 'Body unavailable. The system, plan or browsing session changed. Choose a body.',
  }
  if (!location.hash.startsWith('#body=')) return start(library, library.initialId)
  // Incoming reviewed references only. Custom pack IDs may be reused across installs.
  const link = new URLSearchParams(location.hash.slice(1)).get('body') ?? ''
  const prefix = library.pack.id + '/'
  return start(library, planetPacks.includes(library.pack) && link.startsWith(prefix) ? link.slice(prefix.length) : '')
}

export default function Bodies({ pack, store }: { pack: PlanetPack, store: PlanningStore }) {
  const nav = useContext(BodyNavigationContext)!
  const { view, target, restore } = useSyncExternalStore(nav.subscribe, nav.getSnapshot)
  const state = useSyncExternalStore(store.subscribe, store.getState)
  const library = useMemo(() => libraryFor(pack), [pack])
  useLayoutEffect(() => {
    if (!target && !view) nav.initialize(stale => initialView(library, stale))
  }, [nav, library, target, view, restore])

  const reader = view && <BodyReader library={library} state={state} view={view} context={!!target}
    restore={restore} change={nav.change} back={nav.back} />
  if (!target) return reader
  return <BodyInspection target={target} close={nav.close} pack={pack}
    record={library.record(target.id, state)}
    full={() => nav.full({ ...start(library, target.id), focus: 'heading' })}>
    {reader}
  </BodyInspection>
}
