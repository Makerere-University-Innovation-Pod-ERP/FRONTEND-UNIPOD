import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, ArrowRight, ArrowUpRight, Ban, Calendar, Camera, FileText, Lock, MapPin, Sparkles, User, X } from 'lucide-react';
import {
  useCancelMediaRequest,
  useMediaOverview,
  useMediaQuoteOptions,
  useQuoteMediaRequest,
  useUpdateMediaStatus,
} from '@/hooks/useMedia';
import { nextMediaStep } from '@/lib/media';
import { ErrorBanner, Loading } from './shared';
import '../notifications.css';
import './MediaServicesPage.css';

const COLUMNS = [
  { key: 'REQUESTED', label: 'Requested' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'IN_PRODUCTION', label: 'In production' },
  { key: 'DELIVERED', label: 'Delivered' },
];
const PAYMENT_LABEL = {
  NOT_REQUESTED: 'No invoice issued',
  AWAITING_PROOF: 'Awaiting payment proof',
  PROOF_SUBMITTED: 'Awaiting Finance review',
  CONFIRMED: 'Finance verified',
  REJECTED: 'Payment proof rejected',
  FREE: 'Free service',
};

function formatSchedule(value) {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MediaServicesPage({ token }) {
  const overviewQuery = useMediaOverview(token);
  const overview = overviewQuery.data;
  const [searchParams] = useSearchParams();
  const updateStatus = useUpdateMediaStatus(token);
  const quoteRequest = useQuoteMediaRequest(token);
  const cancelRequest = useCancelMediaRequest(token);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [selectedPriceItemId, setSelectedPriceItemId] = useState('');
  const linkedRequestId = searchParams.get('request');
  const quoteOptions = useMediaQuoteOptions(token, showQuoteForm);

  const allRequests = overview?.requests ?? [];
  const inProductionCount = allRequests.filter((request) => request.status === 'IN_PRODUCTION').length;
  const visibleRequests = activeStatus === 'ALL'
    ? allRequests
    : allRequests.filter((request) => request.status === activeStatus);
  useEffect(() => {
    if (!linkedRequestId || !overview) return;
    const request = overview.requests.find((item) => item.id === linkedRequestId);
    if (request) setSelectedRequest(request);
  }, [linkedRequestId, overview]);

  const handleAdvanceStatus = (request) => {
    const step = nextMediaStep(request);
    if (!step || step.blockedReason) return;

    updateStatus.mutate(
      { id: request.id, status: step.toStatus },
      {
        onSuccess: () => {
          setSelectedRequest((prev) => (prev ? { ...prev, status: step.toStatus } : null));
        },
      },
    );
  };

  const handleCancelRequest = () => {
    if (!selectedRequest) return;
    if (!window.confirm(`Cancel the request "${selectedRequest.title}"? This cannot be undone.`)) return;
    cancelRequest.mutate(selectedRequest.id, {
      onSuccess: closeRequest,
    });
  };

  const selectedStep = selectedRequest ? nextMediaStep(selectedRequest) : null;
  const selectedSchedule = selectedRequest ? formatSchedule(selectedRequest.date) : '';

  const handleQuote = () => {
    if (!selectedRequest || !selectedPriceItemId) return;
    quoteRequest.mutate(
      { id: selectedRequest.id, priceListItemId: selectedPriceItemId },
      {
        onSuccess: (result) => {
          setSelectedRequest((prev) => (prev ? {
            ...prev,
            quotedPriceUgx: result.request.quotedPriceUgx,
            paymentExempt: result.request.paymentExempt,
            payment: { status: result.paymentStatus },
          } : null));
          setShowQuoteForm(false);
        },
      },
    );
  };

  const openRequest = (request) => {
    setSelectedRequest(request);
    setShowQuoteForm(false);
    setSelectedPriceItemId('');
  };
  const closeRequest = () => {
    setSelectedRequest(null);
    setShowQuoteForm(false);
    setSelectedPriceItemId('');
  };

  return (
    <div className="live-page page-enter media-services-page">
      <section className="inbox-hero media-services-hero" aria-labelledby="media-services-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} aria-hidden="true" /> MULTIMEDIA · CREATIVE PRODUCTION</p>
          <h1 id="media-services-title">Media <em>services</em></h1>
          <p className="inbox-hero-description">
            From the first brief to final delivery, keep every podcast, photo shoot and film production moving.
          </p>
          <div className="inbox-hero-meta">
            <span><i /> {allRequests.length} requests tracked</span>
            <span>One creative pipeline · four production stages</span>
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="media-hero-mark"><Camera size={35} strokeWidth={1.5} /></div>
          <div className="inbox-float-card media-hero-float">
            <span className="inbox-float-icon"><Activity size={14} /></span>
            <span><b>{inProductionCount}</b><small>in production</small></span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>

      <ErrorBanner error={overviewQuery.error} fallback="Could not load media requests." />

      <div className="media-board-heading">
        <div>
          <p className="eyebrow">THE STUDIO FLOOR</p>
          <h2>Production pipeline</h2>
          <p>Track each request from intake, through production, to delivery.</p>
        </div>
        <span className="media-board-total"><span />{allRequests.length} requests</span>
      </div>

      {overviewQuery.isLoading ? (
        <Loading label="Loading media requests…" variant="table" />
      ) : !overviewQuery.error && (
        <section className="media-production-table" aria-label="Media Services production requests">
          <div className="media-status-filters" role="group" aria-label="Filter requests by production stage">
            {[
              { key: 'ALL', label: 'All requests', count: allRequests.length },
              ...COLUMNS.map((column) => ({
                ...column,
                count: allRequests.filter((request) => request.status === column.key).length,
              })),
            ].map((filter) => (
              <button
                key={filter.key}
                type="button"
                className={`media-status-filter media-status-filter--${filter.key.toLowerCase().replace('_', '-')} ${activeStatus === filter.key ? 'is-active' : ''}`}
                aria-pressed={activeStatus === filter.key}
                onClick={() => setActiveStatus(filter.key)}
              >
                <span>{filter.label}</span>
                <b>{filter.count}</b>
              </button>
            ))}
          </div>

          <div className="media-table-shell">
            <table className="media-request-table" aria-label="Media Services production requests">
              <thead>
                <tr>
                  <th scope="col">Request</th>
                  <th scope="col">Studio</th>
                  <th scope="col">Assigned to</th>
                  <th scope="col">Schedule</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Stage</th>
                </tr>
              </thead>
              <tbody>
                {visibleRequests.map((item) => {
                  const paymentStatus = item.payment?.status ?? 'NOT_REQUESTED';
                  const stage = COLUMNS.find((column) => column.key === item.status);

                  return (
                    <tr key={item.id} data-testid={`media-row-${item.id}`}>
                      <td>
                        <button
                          type="button"
                          data-testid={`media-card-${item.id}`}
                          className="media-table-request"
                          aria-label={`View media request: ${item.title}`}
                          onClick={() => openRequest(item)}
                        >
                          <span className="media-table-request__icon"><Camera size={16} aria-hidden="true" /></span>
                          <span className="media-table-request__copy">
                            <strong>{item.title}</strong>
                            <small>Open request <ArrowUpRight size={12} aria-hidden="true" /></small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <span className="media-table-detail"><MapPin size={13} aria-hidden="true" />{item.studio?.trim() || 'Not assigned'}</span>
                      </td>
                      <td>
                        <span className="media-table-detail"><User size={13} aria-hidden="true" />{item.assignee || 'Unassigned'}</span>
                      </td>
                      <td>
                        <span className="media-table-detail">
                          <Calendar size={13} aria-hidden="true" />
                          {formatSchedule(item.date) || 'Not scheduled'}
                        </span>
                      </td>
                      <td>
                        <span className={`media-table-pill media-table-pill--payment-${paymentStatus.toLowerCase().replace('_', '-')}`}>
                          {PAYMENT_LABEL[paymentStatus] ?? PAYMENT_LABEL.NOT_REQUESTED}
                        </span>
                      </td>
                      <td>
                        <span className={`media-table-pill media-table-pill--stage-${item.status.toLowerCase().replace('_', '-')}`}>
                          <i />
                          {stage?.label ?? item.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {visibleRequests.length === 0 && (
                  <tr>
                    <td className="media-table-empty" colSpan={6}>No requests in this stage yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {selectedRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-request-dialog-title"
          className="ops-modal-overlay media-modal-overlay"
          onClick={closeRequest}
        >
          <div className="ops-modal media-request-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head">
              <div>
                <span className="ops-modal-eyebrow">MEDIA PRODUCTION REQUEST</span>
                <h3 id="media-request-dialog-title">{selectedRequest.title}</h3>
              </div>
              <button type="button" onClick={closeRequest} className="ops-modal-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className="ops-modal-facts">
              <div className="ops-modal-fact">
                <User size={14} color="var(--muted)" />
                <span><strong>Assignee:</strong> {selectedRequest.assignee || 'Unassigned'}</span>
              </div>
              <div className="ops-modal-fact">
                <MapPin size={14} color="var(--muted)" />
                <span><strong>Studio / Venue:</strong> {selectedRequest.studio || 'Not set'}</span>
              </div>
              {selectedSchedule && (
                <div className="ops-modal-fact">
                  <Calendar size={14} color="var(--muted)" />
                  <span><strong>Scheduled Slot:</strong> {selectedSchedule}</span>
                </div>
              )}
              <div className="ops-modal-fact">
                <FileText size={14} color="var(--muted)" />
                <span><strong>Stage:</strong> {selectedRequest.status.replace('_', ' ')}</span>
              </div>
              <div className="ops-modal-fact">
                <Lock size={14} color="var(--muted)" />
                <span><strong>Payment:</strong> {PAYMENT_LABEL[selectedRequest.payment?.status] ?? PAYMENT_LABEL.NOT_REQUESTED}</span>
              </div>
              {selectedRequest.quotedPriceUgx != null && (
                <div className="ops-modal-fact">
                  <FileText size={14} color="var(--muted)" />
                  <span><strong>Quote:</strong> UGX {selectedRequest.quotedPriceUgx.toLocaleString()}</span>
                </div>
              )}
            </div>

            {selectedRequest.description && <p className="ops-modal-desc">{selectedRequest.description}</p>}

            <div className="ops-modal-actions">
              <button type="button" className="btn btn-outline" onClick={closeRequest}>Close</button>
              {selectedRequest.status !== 'DELIVERED'
                && selectedRequest.quotedPriceUgx == null
                && !selectedRequest.invoiceId && (
                  <button type="button" className="btn btn-outline" onClick={handleCancelRequest} disabled={cancelRequest.isPending}>
                    <Ban size={14} />{cancelRequest.isPending ? 'Cancelling…' : 'Cancel request'}
                  </button>
                )}
              {selectedRequest.quotedPriceUgx == null && !showQuoteForm && (
                <button type="button" className="btn btn-outline" onClick={() => setShowQuoteForm(true)}>
                  Create quote
                </button>
              )}
              {selectedStep && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={Boolean(selectedStep.blockedReason) || updateStatus.isPending}
                  title={selectedStep.blockedReason ?? undefined}
                  onClick={() => handleAdvanceStatus(selectedRequest)}
                >
                  {selectedStep.blockedReason ? <Lock size={14} /> : <ArrowRight size={14} />}
                  {updateStatus.isPending ? 'Updating…' : selectedStep.label}
                </button>
              )}
            </div>
            {showQuoteForm && (
              <div className="form-field" style={{ marginTop: 16 }}>
                <label htmlFor="media-quote-item">Configured Multimedia rate</label>
                <select
                  id="media-quote-item"
                  value={selectedPriceItemId}
                  onChange={(event) => setSelectedPriceItemId(event.target.value)}
                  disabled={quoteOptions.isPending}
                >
                  <option value="">Select a configured rate</option>
                  {(quoteOptions.data ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.service} — UGX {item.priceUgx.toLocaleString()} {item.priceUgx === 0 ? '(Free)' : ''}
                    </option>
                  ))}
                  {quoteOptions.isSuccess && quoteOptions.data.length === 0 && (
                    <option value="" disabled>No active Multimedia rates are configured</option>
                  )}
                </select>
                <p className="live-note">Rates are configured by Finance. A zero rate is explicitly free; paid quotes create an invoice for the submitter.</p>
                {quoteOptions.error && <p role="alert">{quoteOptions.error.message}</p>}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!selectedPriceItemId || quoteRequest.isPending}
                  onClick={handleQuote}
                >
                  {quoteRequest.isPending ? 'Creating…' : 'Issue quote'}
                </button>
                {quoteRequest.error && <p role="alert">{quoteRequest.error.message}</p>}
              </div>
            )}
            {selectedStep?.blockedReason && (
              <p className="live-note" style={{ marginTop: 8 }}>{selectedStep.blockedReason}</p>
            )}
            {updateStatus.error && (
              <p className="live-note" style={{ marginTop: 8 }} role="alert">{updateStatus.error.message}</p>
            )}
            {cancelRequest.error && (
              <p className="live-note" style={{ marginTop: 8 }} role="alert">{cancelRequest.error.message}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
