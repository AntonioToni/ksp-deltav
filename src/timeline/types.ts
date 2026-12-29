import type { CampaignEvent, Mission } from '../campaign'
import type { CalendarDateDraft, CalendarKind } from '../utils/gameTime'

export type Item = CampaignEvent & { missionId: string }
export type Lane = Pick<Mission, 'id' | 'title' | 'span'>
export type View = 'Timeline' | 'Agenda' | 'Checklist'
export type Rail = 'narrow' | 'default' | 'wide'
export type Selection = { missionId: string; eventId?: string }
export type Contact = { kind: 'direct' | 'prep' | 'uncertain'; from: number; to: number; durationS?: number }
export interface Analysis {
  summary(id: string): { count: number; kind?: Contact['kind'] }
  partners(id: string): { other: Item; contact: Contact }[]
}
export interface WindowRange { from: number; span: number }
export interface ChartProps {
  lanes: Lane[]
  items: Item[]
  analysis: Analysis
  calendar: CalendarKind
  prep: number
  reference?: number
  inspected?: number
  selected?: string
  range: WindowRange
  move: (range: WindowRange) => void
  inspect: (ut?: number) => void
  pick: (item: Item) => void
  locked: boolean
  generation: string
  addAt: (missionId: string | undefined, ut: number) => void
  editItem: (item: Item) => void
  reveal?: { id: string }
  rail: Rail
  collapsed: boolean
  setRail: (rail: Rail) => void
  setCollapsed: (value: boolean) => void
  maximized: boolean
  toggleMaximize?: () => void
  scrollTop: number
  onScrollTop: (value: number) => void
}
export type DurationFields = { days: string; hours: string; minutes: string; seconds: string }
export type EventDraft = {
  event: CampaignEvent
  when: CalendarDateDraft
  scheduled: boolean
  known: boolean
  duration: DurationFields
}
