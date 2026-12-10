import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CircleHelp, Clock, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { formatUgx, nextRequestStep } from '@/lib/telecoms';
import { formatDate } from '@/lib/presentation';
import { useTelecomsRequest, useTelecomsRequests } from '@/hooks/useTelecoms';
import { ErrorBanner, Loading, PageHeading, PaymentStatus, RequestStatus } from './shared';
import { formatDateTime, useUnauthorizedRedirect } from './helpers';

const REQUESTS_GUIDE_KEY = 'telecoms-requests-guide-dismissed';
const REQUESTS_GUIDE_STEPS = [
  {
    target: '#telecoms-requests-search',
    title: 'Find and follow a request',
    description: 'Search by request code, customer, service or status to quickly narrow the directory.',
  },
  {
    target: '#telecoms-requests-table',
    title: 'Review request details',
    description: 'Click a row or choose Open to view the full request details.',
  },
  {
    target: '#telecoms-requests-board',
    title: 'Track the workflow',
    description: 'Open the Request Board to see requests grouped by their current stage.',
  },
];

export function RequestsIndexPage({ token, onUnauthorized, modalBackground = false }) {
  const requestsQuery = useTelecomsRequests(token);
  const navigate = useNavigate();
  const [filter, setFilter] = useState('');
  const [guideSeen, setGuideSeen] = useState(
    () => modalBackground || window.localStorage.getItem(REQUESTS_GUIDE_KEY) === 'true',
  );
  const [guideOpen, setGuideOpen] = useState(
    () => !modalBackground && window.localStorage.getItem(REQUESTS_GUIDE_KEY) !== 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  useUnauthorizedRedirect(onUnauthorized, requestsQuery.error);

  useLayoutEffect(() => {
    if (!guideOpen) {
      setSpotlightRect(null);
      return undefined;
    }

    const target = document.querySelector(REQUESTS_GUIDE_STEPS[guideStep].target);
    if (!target) {
      setSpotlightRect(null);
      return undefined;
    }

    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({
        block: guideStep === 2 ? 'center' : 'nearest',
        inline: 'nearest',
        behavior: 'instant',
      });
    }
    const updateSpotlight = () => {
      const bounds = target.getBoundingClientRect();
      const left = Math.max(8, bounds.left - 8);
      const top = Math.max(8, bounds.top - 8);
      const right = Math.min(window.innerWidth - 8, bounds.right + 8);
      const bottom = Math.min(window.innerHeight - 8, bounds.bottom + 8);
      setSpotlightRect({
        left,
        top,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
      });
    };
    updateSpotlight();
    window.addEventListener('resize', updateSpotlight);
    window.addEventListener('scroll', updateSpotlight, true);

    return () => {
      window.removeEventListener('resize', updateSpotlight);
      window.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [guideOpen, guideStep]);

  const dismissGuide = () => {
    window.localStorage.setItem(REQUESTS_GUIDE_KEY, 'true');
    setGuideSeen(true);
    setGuideOpen(false);
    setGuideStep(0);
  };
  const advanceGuide = () => {
    if (guideStep === REQUESTS_GUIDE_STEPS.length - 1) {
      dismissGuide();
      return;
    }
    setGuideStep((step) => step + 1);
  };

  const items = (requestsQuery.data ?? []).filter((req) => {
    if (!filter) return true;
    const term = filter.toLowerCase();
    return (
      req.code?.toLowerCase().includes(term) ||
      req.customerName.toLowerCase().includes(term) ||
      req.serviceWanted.toLowerCase().includes(term) ||
      req.status.toLowerCase().includes(term)
    );
  });

  return (
    <div className="live-page page-enter telecoms-requests-page">
      <PageHeading
        eyebrow="TELECOMS · DIRECTORY"
        title="Telecoms Requests"
        intro="Browse and inspect all service requests, diagnostics and testing cases."
      >
        <button
          type="button"
          aria-label="Quick guide"
          title="Quick guide"
          className={`btn telecoms-requests-page__guide-trigger${guideSeen ? ' telecoms-requests-page__guide-trigger--compact' : ''}`}
          onClick={() => {
            setGuideStep(0);
            setGuideOpen(true);
          }}
        >
          <CircleHelp size={15} aria-hidden="true" />
          <span className="telecoms-requests-page__guide-label">Quick guide</span>
        </button>
        <Link id="telecoms-requests-board" className="btn btn-primary" to="/telecoms/board">View Request Board</Link>
      </PageHeading>

      <ErrorBanner error={requestsQuery.error} fallback="Could not load requests." />

      {guideOpen && (
        createPortal(
          <>
            <div className="telecoms-requests-guide-backdrop" aria-hidden="true">
              {spotlightRect && (
                <div
                  className="telecoms-requests-guide-spotlight"
                  style={spotlightRect}
                />
              )}
            </div>
            <aside
              className="telecoms-requests-guide"
              data-step={guideStep}
              aria-labelledby="telecoms-requests-guide-title"
              aria-describedby="telecoms-requests-guide-description"
              aria-live="polite"
            >
              <div className="telecoms-requests-guide__heading">
                <CircleHelp size={18} aria-hidden="true" />
                <div>
                  <span>QUICK GUIDE · {guideStep + 1} OF {REQUESTS_GUIDE_STEPS.length}</span>
                  <h2 id="telecoms-requests-guide-title">{REQUESTS_GUIDE_STEPS[guideStep].title}</h2>
                </div>
                <button type="button" onClick={dismissGuide} aria-label="Skip guide">
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
              <p id="telecoms-requests-guide-description">
                {REQUESTS_GUIDE_STEPS[guideStep].description}
              </p>
              <div className="telecoms-requests-guide__footer">
                <span>Step {guideStep + 1} of {REQUESTS_GUIDE_STEPS.length}</span>
                <div>
                  {guideStep > 0 && (
                    <button type="button" className="telecoms-requests-guide__back" onClick={() => setGuideStep((step) => step - 1)}>
                      Back
                    </button>
                  )}
                  <button type="button" className="telecoms-requests-guide__next" onClick={advanceGuide}>
                    {guideStep === REQUESTS_GUIDE_STEPS.length - 1 ? 'Finish' : 'Next'}
                  </button>
                </div>
              </div>
            </aside>
          </>,
          document.body,
        )
      )}

      <div className="tx-table-panel telecoms-requests-page__panel">
        <div id="telecoms-requests-search" className="form-field telecoms-requests-page__search">
          <input
            type="search"
            aria-label="Search requests"
            placeholder="Search by code, customer, service, status…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>

        <div id="telecoms-requests-table">
          {requestsQuery.isLoading ? (
            <Loading label="Loading requests…" />
          ) : (
            <div className="live-table-wrap">
              <table className="live-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Customer</th>
                    <th>Service Wanted</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th>Preferred Date</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="live-empty">No requests found.</td>
                    </tr>
                  ) : (
                    items.map((req) => {
                      const requestUrl = `/telecoms/requests/${encodeURIComponent(req.id)}`;

                      return (
                        <tr
                          key={req.id}
                          className="telecoms-requests-page__row"
                          tabIndex={0}
                          aria-label={`Open request ${req.code}`}
                          onClick={(event) => {
                            if (event.target.closest('a, button')) return;
                            navigate(requestUrl);
                          }}
                          onKeyDown={(event) => {
                            if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
                            event.preventDefault();
                            navigate(requestUrl);
                          }}
                        >
                          <td className="tx-mono"><b>{req.code}</b></td>
                          <td>{req.customerName} <small>({req.customerType})</small></td>
                          <td>{req.serviceWanted}</td>
                          <td><RequestStatus status={req.status} /></td>
                          <td><PaymentStatus status={req.payment.status} /></td>
                          <td>{formatDate(req.preferredDate)}</td>
                          <td>
                            <Link className="btn btn-sm" to={requestUrl}>
                              Open
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function RequestPage({ token, onUnauthorized }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const closeModal = useCallback(
    () => navigate('/telecoms/requests', { replace: true }),
    [navigate],
  );
  const requestQuery = useTelecomsRequest(token, id ?? '');
  useUnauthorizedRedirect(onUnauthorized, requestQuery.error);

  const request = requestQuery.data;
  return (
    <>
      <div className="telecoms-request-detail-background" aria-hidden="true">
        <RequestsIndexPage token={token} onUnauthorized={onUnauthorized} modalBackground />
      </div>
      <RequestDetailModal request={request} onClose={closeModal}>
        {requestQuery.isLoading ? (
          <Loading label="Loading request file…" variant="detail" />
        ) : requestQuery.error ? (
          <ErrorBanner error={requestQuery.error} fallback="Could not load request details." />
        ) : request ? (
          <RequestDetailView request={request} />
        ) : (
          <div className="telecoms-request-detail-state">
            <h3>Request not found</h3>
            <p>This request may have been removed or its link is no longer valid.</p>
          </div>
        )}
      </RequestDetailModal>
    </>
  );
}

function RequestDetailModal({ request, children, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();

    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  const handleKeyDown = (event) => {
    if (event.key !== 'Tab') return;
    const focusable = event.currentTarget.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      event.preventDefault();
      dialogRef.current?.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className="telecoms-theme telecoms-request-detail-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="telecoms-request-detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="telecoms-request-detail-title"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <header className="telecoms-request-detail-dialog__header">
          <div className="telecoms-request-detail-dialog__heading">
            <p>TELECOMS · {request?.code || 'REQUEST FILE'}</p>
            <h2 id="telecoms-request-detail-title">{request?.serviceWanted || 'Request details'}</h2>
            {request && (
              <span>
                {request.customerName} ({request.customerType}) · Submitted {formatDate(request.createdAt)}
              </span>
            )}
          </div>
          <div className="telecoms-request-detail-dialog__actions">
            {request && (
              <div className="tx-row-status">
                <RequestStatus status={request.status} />
                <PaymentStatus status={request.payment.status} />
              </div>
            )}
            <button type="button" className="telecoms-request-detail-dialog__close" onClick={onClose} aria-label="Close request details">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="telecoms-request-detail-dialog__body">{children}</div>
      </section>
    </div>,
    document.body,
  );
}

function RequestDetailView({ request }) {
  const step = nextRequestStep(request);

  return (
    <div className="telecoms-request-detail-content">
      <div className="tx-review">
        {/* Left side: Technical record */}
        <div className="tx-stack">
          <section className="live-panel">
            <h3 className="tx-panel-title">Diagnostic & Testing Record (TL4)</h3>
            <dl className="tx-facts single">
              <div>
                <dt>Assigned Technician</dt>
                <dd>{request.workDetails?.technician || 'Not assigned'}</dd>
              </div>
              <div>
                <dt>Parts / Supplies Used</dt>
                <dd>{request.workDetails?.partsUsed || 'Not recorded'}</dd>
              </div>
              <div>
                <dt>Bench / Testing Time</dt>
                <dd>{request.workDetails?.timeSpent || 'Not recorded'}</dd>
              </div>
              <div>
                <dt>Technician Observations & Results</dt>
                <dd>{request.workDetails?.notes || 'No notes recorded'}</dd>
              </div>
            </dl>
          </section>

          {/* Audit History */}
          <section className="live-panel telecoms-history-panel" style={{ marginTop: '20px' }}>
            <h3 className="tx-panel-title" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--ink)', marginBottom: '16px' }}>
              Activity & State History
            </h3>
            <div className="telecoms-history-list" style={{ display: 'grid', gap: '12px' }}>
              {request.history.map((entry, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '14px',
                    padding: '14px 16px',
                    background: 'var(--surface-raised)',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                  }}
                >
                  <span
                    style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: '#176b52',
                      marginTop: '5px',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--green)', background: 'var(--green-bg)', padding: '3px 10px', borderRadius: '4px', letterSpacing: '0.04em' }}>
                          {entry.status}
                        </span>
                        <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--ink-soft)' }}>
                          by <strong style={{ color: 'var(--ink)' }}>{entry.by}</strong>
                        </span>
                      </div>
                      <time style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700, color: 'var(--ink)', background: 'var(--surface)', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border)', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' }}>
                        <Clock size={13} style={{ color: 'var(--green)' }} />
                        {formatDateTime(entry.at)}
                      </time>
                    </div>
                    {entry.note && (
                      <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--ink)', lineHeight: 1.55 }}>
                        {entry.note}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right side: Summary & workflow status */}
        <div className="tx-stack">
          <section className="live-panel">
            <h3 className="tx-panel-title">Request Overview</h3>
            <dl className="tx-facts single">
              <div>
                <dt>Equipment Involved</dt>
                <dd>{request.equipmentInvolved || 'None stated'}</dd>
              </div>
              <div>
                <dt>Preferred Date</dt>
                <dd>{formatDate(request.preferredDate)}</dd>
              </div>
              <div>
                <dt>Quote Amount</dt>
                <dd>{request.quote ? formatUgx(request.quote.amount) : 'Not quoted'}</dd>
              </div>
              <div>
                <dt>Payment Reference</dt>
                <dd>{request.payment.reference || 'Pending verification'}</dd>
              </div>
            </dl>
          </section>

          {/* Transition Control */}
          <section className="live-panel">
            <h3 className="tx-panel-title">Workflow Progression</h3>
            {step ? (
              <dl className="tx-facts single">
                <div>
                  <dt>Current state</dt>
                  <dd>{request.status}</dd>
                </div>
                <div>
                  <dt>Next operational stage</dt>
                  <dd>{step.toStatus}</dd>
                </div>
                {step.blockedReason && (
                  <div>
                    <dt>Next stage availability</dt>
                    <dd>{step.blockedReason}</dd>
                  </div>
                )}
              </dl>
            ) : (
              request.status === 'DONE' ? (
                <p className="tx-success">This request is complete.</p>
              ) : (
                <p className="tx-inline-note">
                  {request.status === 'NEW'
                    ? 'This request is awaiting review and a quote.'
                    : `No operational action is available while this request is ${request.status}.`}
                </p>
              )
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
