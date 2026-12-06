import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Check, ClipboardCheck, Copy, FileSearch, Inbox, Search, Sparkles } from 'lucide-react';
import { formatDate } from '@/lib/presentation';
import './BriefSubmittedPage.css';

const CONFETTI = Array.from({ length: 18 }, (_, index) => index);

export function BriefSubmittedPage({ isSubmitter = false }) {
  const location = useLocation();
  const submission = location.state?.submission;
  const [copied, setCopied] = useState(false);

  if (!submission) {
    return (
      <div className="live-page page-enter brief-done-page">
        <section className="brief-done-empty">
          <span className="brief-done-empty-icon" aria-hidden="true"><Search size={26} /></span>
          <p className="eyebrow">NOT FOUND</p>
          <h1>Nothing to confirm.</h1>
          <p>This confirmation screen only appears right after submitting a brief.</p>
          <div className="brief-done-actions">
            <Link className="btn btn-primary" to="/submissions/new">Submit a brief<ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
        </section>
      </div>
    );
  }

  const isServiceRequest = String(submission.category ?? '').toLowerCase() === 'service_request';
  const reference = submission.code || submission.id;
  const journey = isServiceRequest
    ? [
      { label: 'Request submitted', Icon: Check },
      { label: 'Service team review', Icon: ClipboardCheck },
      { label: 'Availability & next steps', Icon: Inbox },
    ]
    : [
      { label: 'Brief submitted', Icon: Check },
      { label: 'Reception check', Icon: ClipboardCheck },
      { label: 'Sent to a department', Icon: FileSearch },
    ];

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(String(reference));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="live-page page-enter brief-done-page">
      <section className="brief-done-card">
        <div className="brief-done-aurora" aria-hidden="true" />

        <div className="brief-done-hero">
          <div className="brief-done-seal" aria-hidden="true">
            <span className="brief-done-seal-halo" />
            <span className="brief-done-seal-orbit" />
            <svg className="brief-done-check" viewBox="0 0 64 64">
              <circle className="brief-done-check-circle" cx="32" cy="32" r="28" />
              <path className="brief-done-check-mark" d="M20 33.5 28.5 42 45 24" />
            </svg>
            <span className="brief-done-confetti">
              {CONFETTI.map((index) => <i key={index} style={{ '--i': index }} />)}
            </span>
          </div>

          <p className="eyebrow brief-done-eyebrow">
            <Sparkles size={13} aria-hidden="true" />
            {isServiceRequest ? 'SERVICE REQUEST SUBMITTED' : 'BRIEF SUBMITTED'}
          </p>
          <h1>Thanks — <span>{isServiceRequest ? 'your request is in.' : 'your brief is in.'}</span></h1>
        </div>

        <div className="brief-done-ticket">
          <div className="brief-done-ticket-main">
            <span className="brief-done-label">Tracking reference</span>
            <p className="brief-done-reference">{reference}</p>
            <button type="button" className="brief-done-copy" onClick={() => void copyReference()} aria-live="polite">
              {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy reference'}
            </button>
          </div>
          <div className="brief-done-ticket-stub">
            <span className="brief-done-label">Submitted</span>
            <p>{formatDate(submission.createdAt)}</p>
          </div>
        </div>

        <ol className="brief-done-journey" aria-label="Where it goes next">
          {journey.map(({ label, Icon }, index) => (
            <li key={label} className={index === 0 ? 'is-done' : index === 1 ? 'is-next' : ''}>
              <span className="brief-done-journey-node" aria-hidden="true"><Icon size={15} /></span>
              <span className="brief-done-journey-label">{label}</span>
              <small>{index === 0 ? 'Done' : index === 1 ? 'Up next' : 'Later'}</small>
            </li>
          ))}
        </ol>

        <div className="brief-done-next">
          <span className="brief-done-label">What happens next</span>
          <p>{isServiceRequest
            ? 'The service team will review your request and contact you about availability and next steps. You can follow updates from your Service Requests page.'
            : "Reception will check your brief for completeness, then forward it to the right department for review. You'll see status updates on your brief's page as it progresses — no action is needed from you right now."}</p>
        </div>

        <div className="brief-done-actions">
          {isSubmitter
            ? <Link className="btn btn-primary" to={isServiceRequest ? '/my-submissions/service-requests' : '/my-submissions'}>{isServiceRequest ? 'Track service requests' : 'Track my submissions'}<ArrowRight size={15} aria-hidden="true" /></Link>
            : <Link className="btn btn-primary" to={`/submissions/${submission.id}`}>View my brief<ArrowRight size={15} aria-hidden="true" /></Link>}
          {!isSubmitter && <Link className="btn btn-outline" to="/my-submissions">Back to my submissions</Link>}
        </div>
      </section>
    </div>
  );
}
