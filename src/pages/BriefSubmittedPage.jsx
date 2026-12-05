import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, CheckCircle2, Copy } from 'lucide-react';
import './BriefSubmittedPage.css';

function formatSubmissionDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function BriefSubmittedPage({ isSubmitter = false }) {
  const location = useLocation();
  const submission = location.state?.submission;
  const [copyFeedback, setCopyFeedback] = useState('');

  if (!submission) {
    return (
      <div className="live-page page-enter">
        <section className="live-panel">
          <p className="eyebrow">NOT FOUND</p>
          <h1>Nothing to confirm.</h1>
          <p>This confirmation screen only appears right after submitting a brief.</p>
          <div className="form-actions" style={{ justifyContent: 'flex-start' }}>
            <Link className="btn btn-primary" to="/submissions/new">Submit a brief</Link>
          </div>
        </section>
      </div>
    );
  }

  const isServiceRequest = String(submission.category ?? '').toLowerCase() === 'service_request';
  const reference = submission.code || submission.id;

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(reference);
      setCopyFeedback('Tracking reference copied.');
    } catch {
      setCopyFeedback('Could not copy the reference. Select it directly from this page.');
    }
  }

  return (
    <div className="live-page page-enter">
      <section className="live-panel brief-submitted-panel">
        <p className="eyebrow">{isServiceRequest ? 'SERVICE REQUEST SUBMITTED' : 'BRIEF SUBMITTED'}</p>
        <div className="brief-submitted-icon" aria-hidden="true">
          <CheckCircle2 size={32} />
        </div>
        <h1>{isServiceRequest ? 'Thanks — your request is in.' : 'Thanks — your brief is in.'}</h1>
        <div className="case-fields">
          <div className="case-field">
            <span>Tracking reference</span>
            <p className="brief-reference-value">
              <span className="brief-reference-code">{reference}</span>
              <button
                type="button"
                className="brief-reference-copy"
                onClick={() => void copyReference()}
                aria-label="Copy tracking reference"
                title="Copy tracking reference"
              >
                {copyFeedback === 'Tracking reference copied.' ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </p>
            {copyFeedback && (
              <small
                className="brief-reference-feedback"
                role={copyFeedback === 'Tracking reference copied.' ? 'status' : 'alert'}
              >
                {copyFeedback}
              </small>
            )}
          </div>
          <div className="case-field"><span>Submitted</span><p>{formatSubmissionDateTime(submission.submittedAt)}</p></div>
          <div className="case-field"><span>What happens next</span><p>{isServiceRequest
            ? 'The service team will review your request and contact you about availability and next steps. You can follow updates from your Service Requests page.'
            : "Reception will check your brief for completeness, then it moves into fact-finding. You'll see status updates on your brief's page as it progresses — no action is needed from you right now."}</p></div>
        </div>
        <div className="form-actions">
          {isSubmitter
            ? <Link className="btn btn-primary" to={isServiceRequest ? '/my-submissions/service-requests' : '/my-submissions'}>{isServiceRequest ? 'Track service requests' : 'Track my submissions'}</Link>
            : <Link className="btn btn-primary" to={`/submissions/${submission.id}`}>View my brief</Link>}
          {!isSubmitter && <Link className="btn btn-outline" to="/my-submissions">Back to my submissions</Link>}
        </div>
      </section>
    </div>
  );
}
