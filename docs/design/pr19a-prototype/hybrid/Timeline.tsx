import { useContext } from 'react'
import Workspace from '../../../../src/timeline/Workspace'
import { asRecord } from '../scenario'
import { Current } from './model'


export default function Timeline() {
  const campaign = useContext(Current)
  return <div className="tl timeline">{campaign
    ? <Workspace key={campaign.id} initial={asRecord(campaign)} leave={() => window.dispatchEvent(new Event('library-locked'))} />
    : <p className="pad">No campaigns yet. Start from a planner to create one.</p>}</div>
}
