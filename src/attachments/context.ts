import { createContext, useContext } from 'react'
import type { LoadedCampaign } from '../campaign'
import type { PlanSection } from '../planning/snapshots'

export type Arrival = { record: LoadedCampaign; missionId?: string }
export type Request = { host: PlanSection } | {
  host: 'timeline'
  record: LoadedCampaign
  missionId: string
  hidesReleases: (missionId: string) => boolean
  viewReleases: (missionId: string, eventId: string, dated: boolean) => void
  viewChecklist: (missionId: string, id: string | undefined, page: { last: boolean; limit: number }) => void
  saved: (next: LoadedCampaign) => void
  refreshed: (next: LoadedCampaign) => void
}

interface Attachments {
  open(request: Request): void
  arrival?: Arrival
  arrived(): void
}

export const AttachmentContext = createContext<Attachments>({ open() {}, arrived() {} })
export const useAttachments = () => useContext(AttachmentContext)
