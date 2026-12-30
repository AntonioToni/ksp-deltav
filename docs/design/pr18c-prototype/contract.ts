// Installed as src/study/ in a disposable archive only.
import type { PlanningStore } from '../planning/store'
import type { PlanetPack } from '../types/planner'

export type Cue = 'from' | 'to' | 'add' | 'info' | 'edit' | 'remove' | 'locate' | 'copy' | 'move' | 'time' | 'zoom' | 'antenna'
export interface Action {
  label: string
  icon: Cue
  disabled?: string
  // Return a second step (e.g. preview), or commit to the disposable fixture and dismiss.
  run: () => Target | void
}
export interface Target {
  id: string
  title: string
  kind: string
  summary: string
  actions: Action[]
  confirm?: boolean
}
export interface Point { x: number; y: number }
export interface Surface {
  store: PlanningStore
  pack: PlanetPack
  scenario: string
}
export type Resolve = (element: Element, point: Point, surface: Surface) => Target | undefined
