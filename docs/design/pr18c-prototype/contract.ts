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
  compact?: { fact: string; context?: string; brief?: string }
  confirm?: boolean
}
export interface Point { x: number; y: number }
export interface Surface {
  store: PlanningStore
  pack: PlanetPack
  scenario: string
}
export type Resolve = (element: Element, point: Point, surface: Surface) => Target | undefined

export const variants = {
  a: { label: 'A', menu: true, sheet: false, width: 254 },
  b: { label: 'B', menu: false, sheet: true, width: 324 },
  bplus: { label: 'B+', menu: false, sheet: true, width: 288 },
} as const
export type Design = keyof typeof variants

export function readDesign(value: string | null): Design {
  switch (value) {
    case 'a':
    case 'b':
    case 'bplus':
      return value
    default:
      return 'a'
  }
}
