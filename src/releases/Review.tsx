import { BatchDialog, Destination, type BatchProps } from '../attachments/BatchDialog'
import { campaigns } from '../campaign'
import { prepareReleases, type ReleaseReview, type ReleaseStage } from '../campaign/releases'
import { advanceChecklists } from '../checklist/memory'
import { Choices } from './Choices'
import './review.css'

type Props = BatchProps & { hidden: boolean; view: (id: string, dated: boolean) => void }

export default function Review(props: Props) {
  const { base, missionId, close, view, hidden } = props
  const path = <div className="ap-path"><Destination base={base} missionId={missionId} /></div>
  return <BatchDialog<ReleaseReview, ReleaseStage> {...props} prepareReview={prepareReleases}
    headingId="release-heading" title="Schedule releases" success="Releases saved" reading="Reading attached deployment…"
    className="release-review" width={720}
    editor={({ review, publish, ...editor }) => <Choices key={review.base.token} {...editor} review={review} destination={path}
      save={(stage, acknowledged) => {
        if (stage.addedIds.length && !stage.issue && (!stage.repeat || acknowledged)) publish(stage,
          () => campaigns.addReleases(review, stage, acknowledged),
          saved => advanceChecklists(base, saved))
      }} />}
    receiptBody={receipt => {
      const first = receipt.rows.find(r => r.selected)!
      const dated = first.utS !== undefined
      return <>
        <div className="ap-body">
          {path}
          <p role="status" className="ap-good">{receipt.addedIds.length} added to {dated ? 'Agenda' : 'Checklist'} · {first.event.title} first</p>
          <small>The attached plan and previous events are unchanged. Edit each milestone in Timeline.</small>
          {hidden && <small>Viewing the first release clears only filters that hide it.</small>}
        </div>
        <footer>
          <button onClick={close}>Done</button>
          <button className="ap-primary" onClick={() => view(first.event.id, dated)}>View {dated ? 'Agenda' : 'Checklist'}</button>
        </footer>
      </>
    }} />
}
