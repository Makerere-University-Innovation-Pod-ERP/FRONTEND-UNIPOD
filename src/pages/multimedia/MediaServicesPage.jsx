import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { X, Calendar, MapPin, User, FileText, ArrowRight, Lock } from 'lucide-react';
import {
  useMediaOverview,
  useMediaQuoteOptions,
  useQuoteMediaRequest,
  useUpdateMediaStatus,
} from '@/hooks/useMedia';
import { nextMediaStep } from '@/lib/media';
import { ErrorBanner, Loading } from './shared';

const COLUMNS = [
  { key: 'REQUESTED', label: 'REQUESTED' },
  { key: 'SCHEDULED', label: 'SCHEDULED' },
  { key: 'IN_PRODUCTION', label: 'IN PRODUCTION' },
  { key: 'DELIVERED', label: 'DELIVERED' },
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
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [selectedPriceItemId, setSelectedPriceItemId] = useState('');
  const linkedRequestId = searchParams.get('request');
  const quoteOptions = useMediaQuoteOptions(token, showQuoteForm);

  const allRequests = overview?.requests ?? [];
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
    <div className="live-page page-enter">
      <div className="live-page-heading">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>Media Services</h1>
          <p>Podcast, photography, filming and production requests from intake to delivery.</p>
        </div>
      </div>

      <ErrorBanner error={overviewQuery.error} fallback="Could not load media requests." />

      {overviewQuery.isLoading ? (
        <Loading label="Loading media requests…" variant="board" columns={COLUMNS.length} />
      ) : !overviewQuery.error && (
        <section className="ops-board" aria-label="Media Services Kanban board">
          {COLUMNS.map((column) => {
            const items = allRequests.filter((item) => item.status === column.key);
            return (
              <div key={column.key} className="ops-column">
                <div className="ops-column-head">
                  <b>{column.label}</b>
                  <span>{items.length}</span>
                </div>
                {items.length === 0 && <p className="ops-column-empty">Nothing here.</p>}
                {items.map((item) => (
                  <article
                    key={item.id}
                    data-testid={`media-card-${item.id}`}
                    onClick={() => openRequest(item)}
                    className="ops-card"
                  >
                    <h2>{item.title}</h2>
                    <p>{item.studio && item.studio.trim() ? item.studio : 'Not set'}</p>
                    <p>{item.assignee || 'Unassigned'}</p>
                  </article>
                ))}
              </div>
            );
          })}
        </section>
      )}

      {selectedRequest && (
        <div role="dialog" aria-modal="true" className="ops-modal-overlay" onClick={closeRequest}>
          <div className="ops-modal" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head">
              <div>
                <span className="ops-modal-eyebrow">Media Request</span>
                <h3>{selectedRequest.title}</h3>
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
                  {selectedStep.label}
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
          </div>
        </div>
      )}
    </div>
  );
}
