import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, UserPlus } from 'lucide-react';
import { formatDate } from '@/lib/presentation';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';
import { ReceptionHero } from './shared';

const DONE_GUIDE_STEPS = [
  {
    target: '.walkin-done-page .inbox-hero',
    title: 'The brief is recorded',
    description: 'The submission went in. From here you can help another visitor or go back to reception home.',
  },
  {
    target: '#walk-in-summary',
    title: 'Who owns it',
    description: 'The visitor is the owner and you are shown as the person who assisted. Give them the tracking reference so they can follow it.',
  },
];

/**
 * Shown right after a walk-in brief is created. It makes the acceptance rule visible:
 * the walk-in is the OWNER, and the receptionist is shown as ASSISTED BY.
 */
export function WalkInSubmittedPage({ staffName }) {
  const location = useLocation();
  const submission = location.state?.submission;
  const onBehalfOf = location.state?.onBehalfOf;
  const recorded = Boolean(submission && onBehalfOf);
  const guide = usePageGuide({ storageKey: 'reception-walk-in-done-guide-dismissed', steps: DONE_GUIDE_STEPS, ready: recorded });

  if (!submission || !onBehalfOf) {
    return (
      <div className="live-page page-enter">
        <ReceptionHero
          id="walk-in-empty-title"
          eyebrow="NOTHING TO SHOW"
          title={<>No walk-in brief <em>submitted</em></>}
          description="Start a new walk-in submission from the reception desk when helping an in-person visitor."
          metaPrimary="Walk-in intake"
          metaSecondary="Assisted submission flow"
          icon={UserPlus}
          statValue="Ready"
          statLabel="front desk"
          actions={(
            <Link className="btn btn-primary" to="/reception/walk-in"><UserPlus size={15} />Start a walk-in submission</Link>
          )}
        />
      </div>
    );
  }

  return (
    <div className="live-page page-enter walkin-done-page">
      <ReceptionHero
        id="walk-in-submitted-title"
        eyebrow="WALK-IN BRIEF SUBMITTED"
        title={<>The brief <em>is in.</em></>}
        description={`Recorded for ${onBehalfOf.name} with ${staffName || 'Reception'} listed as assisting.`}
        metaPrimary={submission.code || submission.id}
        metaSecondary={`Submitted ${formatDate(submission.createdAt)}`}
        icon={CheckCircle2}
        statValue={submission.code || 'In'}
        statLabel="brief recorded"
        actions={(
          <>
            <PageGuideTrigger guide={guide} tooltip="Open a guided walkthrough of this page." />
            <Link className="btn btn-primary" to="/reception/walk-in"><UserPlus size={15} />Help another walk-in</Link>
            <Link className="btn btn-outline" to="/reception/home"><ArrowLeft size={15} />Back to reception home</Link>
          </>
        )}
      />
      <section id="walk-in-summary" className="live-panel" role="status" aria-labelledby="walk-in-submitted-title">
        <div className="case-fields">
          <div className="case-field"><span>Tracking reference</span><p>{submission.code || submission.id}</p></div>
          <div className="case-field"><span>Title</span><p>{submission.title}</p></div>
          <div className="case-field"><span>Owner</span><p>{onBehalfOf.name} ({onBehalfOf.email})</p></div>
          <div className="case-field"><span>Assisted by</span><p>{staffName || 'Reception'}</p></div>
          <div className="case-field"><span>Submitted</span><p>{formatDate(submission.createdAt)}</p></div>
        </div>
      </section>
      <PageGuide guide={guide} steps={DONE_GUIDE_STEPS} label="Walk-in confirmation" titleId="walk-in-done-guide" />
    </div>
  );
}
