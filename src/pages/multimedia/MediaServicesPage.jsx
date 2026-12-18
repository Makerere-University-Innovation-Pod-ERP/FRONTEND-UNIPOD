import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, ArrowRight, ArrowUpRight, Ban, Calendar, Camera, Check, FileText, Lock, MapPin, Sparkles, User, X } from 'lucide-react';
import {
  useCancelMediaRequest,
  useCompleteMediaRequest,
  useDeliverMediaRequest,
  useMediaStudios,
  useUpdateMediaDetails,
  useMediaOverview,
  useMediaQuoteOptions,
  useQuoteMediaRequest,
  useUpdateMediaStatus,
} from '@/hooks/useMedia';
import { mediaSlaState, nextMediaStep } from '@/lib/media';
import { ErrorBanner, Loading } from './shared';
import '../notifications.css';
import './MediaServicesPage.css';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';

const GUIDE_KEY = 'media-services-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '#media-hero-actions',
    title: 'Your production pipeline',
    description: 'This page tracks every podcast, photo shoot and film request from first brief to final delivery.',
  },
  {
    target: '.media-status-filters',
    title: 'Filter by production stage',
    description: 'Switch between intake, production, review and delivery to focus on one stage.',
  },
  {
    target: '.media-production-table',
    title: 'Open a request',
    description: 'Select a request to see its brief, assign a studio and move it to the next stage.',
  },
];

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

function SlaBadge({ sla }) {
  if (!sla) return null;
  const tone = sla.overdue ? 'overdue' : sla.dueSoon ? 'due-soon' : 'on-track';
  const suffix = sla.overdue ? ' · overdue' : sla.dueSoon ? ' · due soon' : '';
  return (
    <span className={`media-sla media-sla--${tone}`} title={`SLA deadline ${formatSchedule(sla.dueAt)}`}>
      SLA {formatSchedule(sla.dueAt)}{suffix}
    </span>
  );
}

function DialogFact({ icon: Icon, label, value }) {
  return (
    <div className="media-dialog-fact">
      <span aria-hidden="true"><Icon size={16} /></span>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** Studio, assignee and date of an open request. Blank studio or date leaves it unchanged. */
function AssignmentForm({ token, request, onSaved, onCancel }) {
  const studios = useMediaStudios(token, true);
  const update = useUpdateMediaDetails(token);
  const [studioId, setStudioId] = useState('');
  const [assignee, setAssignee] = useState(request.assignee ?? '');
  const [date, setDate] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const details = { assignee: assignee.trim() };
    if (studioId) details.studioId = studioId;
    if (date) details.date = new Date(date).toISOString();
    update.mutate({ id: request.id, details }, { onSuccess: onSaved });
  };

  return (
    <form className="media-dialog-assign" onSubmit={submit}>
      <label>
        Studio
        <select value={studioId} onChange={(event) => setStudioId(event.target.value)} disabled={studios.isPending}>
          <option value="">{request.studio ? `Keep ${request.studio}` : 'Select a studio'}</option>
          {(studios.data ?? []).map((studio) => (
            <option key={studio.id} value={studio.id}>{studio.name}</option>
          ))}
        </select>
      </label>
      <label>
        Assigned to
        <input value={assignee} maxLength={200} placeholder="Name of the person" onChange={(event) => setAssignee(event.target.value)} />
      </label>
      <label>
        Date and time
        <input type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
      {studios.isSuccess && studios.data.length === 0 && (
        <p className="live-note">No studios are set up yet. Add a facility with the Multimedia department first.</p>
      )}
      {(studios.error || update.error) && (
        <p className="media-dialog-error" role="alert">{(update.error ?? studios.error).message}</p>
      )}
      <div>
        <button type="button" className="btn btn-outline" onClick={onCancel}>Discard</button>
        <button type="submit" className="btn btn-primary" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save assignment'}
        </button>
      </div>
    </form>
  );
}

const EMPTY_DELIVERY_LINK = { name: '', url: '' };

export function MediaServicesPage({ token }) {
  const overviewQuery = useMediaOverview(token);
  const overview = overviewQuery.data;
  const [searchParams] = useSearchParams();
  const updateStatus = useUpdateMediaStatus(token);
  const deliverRequest = useDeliverMediaRequest(token);
  const completeRequest = useCompleteMediaRequest(token);
  const quoteRequest = useQuoteMediaRequest(token);
  const cancelRequest = useCancelMediaRequest(token);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [showDeliverForm, setShowDeliverForm] = useState(false);
  const [completedRequestId, setCompletedRequestId] = useState(null);
  const [selectedPriceItemId, setSelectedPriceItemId] = useState('');
  const [deliveryLinks, setDeliveryLinks] = useState([EMPTY_DELIVERY_LINK]);
  const [deliveryNote, setDeliveryNote] = useState('');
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
    if (step.toStatus === 'DELIVERED') {
      setShowDeliverForm(true);
      return;
    }

    updateStatus.mutate(
      { id: request.id, status: step.toStatus },
      {
        onSuccess: () => {
          setSelectedRequest((prev) => (prev ? { ...prev, status: step.toStatus } : null));
        },
      },
    );
  };

  const handleDeliver = () => {
    if (!selectedRequest) return;
    const links = deliveryLinks
      .map((link) => ({ name: link.name.trim(), url: link.url.trim() }))
      .filter((link) => link.url);
    const note = deliveryNote.trim();
    if (links.length === 0 && !note) return;

    deliverRequest.mutate(
      {
        id: selectedRequest.id,
        payload: {
          delivery_links: links,
          file_ids: [],
          note_to_submitter: note || null,
        },
      },
      {
        onSuccess: (saved) => {
          setSelectedRequest((prev) => (prev ? { ...prev, ...saved, status: 'DELIVERED' } : null));
          setShowDeliverForm(false);
          setDeliveryLinks([EMPTY_DELIVERY_LINK]);
          setDeliveryNote('');
        },
      },
    );
  };

  const handleComplete = (request) => {
    completeRequest.mutate(request.id, {
      onSuccess: (saved) => {
        setSelectedRequest((prev) => (prev ? { ...prev, ...saved } : null));
        setCompletedRequestId(request.id);
      },
    });
  };

  const handleCancelRequest = () => {
    if (!selectedRequest) return;
    if (!window.confirm(`Cancel the request "${selectedRequest.title}"? This cannot be undone.`)) return;
    cancelRequest.mutate(selectedRequest.id, {
      onSuccess: closeRequest,
    });
  };

  const isDialogOpen = Boolean(selectedRequest);
  useEffect(() => {
    if (!isDialogOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeRequest();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isDialogOpen]);

  const selectedStageIndex = COLUMNS.findIndex((column) => column.key === selectedRequest?.status);
  const selectedPayment = selectedRequest?.payment?.status ?? 'NOT_REQUESTED';
  const selectedStep = selectedRequest ? nextMediaStep(selectedRequest) : null;
  const selectedSchedule = selectedRequest ? formatSchedule(selectedRequest.date) : '';
  const selectedSla = selectedRequest ? mediaSlaState(selectedRequest) : null;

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
    setShowAssignForm(false);
    setShowQuoteForm(false);
    setShowDeliverForm(false);
    setCompletedRequestId(null);
    setSelectedPriceItemId('');
    setDeliveryLinks([EMPTY_DELIVERY_LINK]);
    setDeliveryNote('');
  };
  const closeRequest = () => {
    setSelectedRequest(null);
    setShowQuoteForm(false);
    setShowDeliverForm(false);
    setCompletedRequestId(null);
    setSelectedPriceItemId('');
    setDeliveryLinks([EMPTY_DELIVERY_LINK]);
    setDeliveryNote('');
  };

  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: !overviewQuery.isLoading });

  return (
    <div className="live-page page-enter media-services-page">
      <PageGuide guide={guide} steps={GUIDE_STEPS} label='Media services' titleId='media-guide' />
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
          <div className="inbox-hero-actions" id="media-hero-actions">
            <PageGuideTrigger guide={guide} />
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
                        <SlaBadge sla={mediaSlaState(item)} />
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
            <header className="media-dialog-head">
              <span className="media-dialog-head__icon" aria-hidden="true"><Camera size={22} /></span>
              <div>
                <span className="media-dialog-eyebrow">MEDIA PRODUCTION REQUEST</span>
                <h3 id="media-request-dialog-title">{selectedRequest.title}</h3>
              </div>
              <button type="button" onClick={closeRequest} className="media-dialog-close" aria-label="Close">
                <X size={16} />
              </button>
            </header>

            <div className="media-dialog-body">
              <ol className="media-dialog-stages" aria-label="Production stage">
                {COLUMNS.map((column, index) => {
                  const done = index < selectedStageIndex || selectedRequest.status === 'DELIVERED';
                  const current = index === selectedStageIndex;
                  return (
                    <li
                      key={column.key}
                      className={done ? 'is-done' : current ? 'is-current' : undefined}
                      aria-current={current ? 'step' : undefined}
                    >
                      <i aria-hidden="true">{done ? <Check size={13} /> : index + 1}</i>
                      <span>{column.label}</span>
                    </li>
                  );
                })}
              </ol>

              <dl className="media-dialog-facts">
                <DialogFact icon={User} label="Assignee" value={selectedRequest.assignee || 'Unassigned'} />
                <DialogFact icon={MapPin} label="Studio / Venue" value={selectedRequest.studio || 'Not set'} />
                <DialogFact icon={Calendar} label="Scheduled slot" value={selectedSchedule || 'Not scheduled'} />
                {selectedSla && (
                  <DialogFact icon={Calendar} label="SLA deadline" value={<SlaBadge sla={selectedSla} />} />
                )}
                <DialogFact
                  icon={Lock}
                  label="Payment"
                  value={(
                    <span className={`media-table-pill media-table-pill--payment-${selectedPayment.toLowerCase().replace('_', '-')}`}>
                      {PAYMENT_LABEL[selectedPayment] ?? PAYMENT_LABEL.NOT_REQUESTED}
                    </span>
                  )}
                />
                {selectedRequest.quotedPriceUgx != null && (
                  <DialogFact icon={FileText} label="Quote" value={`UGX ${selectedRequest.quotedPriceUgx.toLocaleString()}`} />
                )}
              </dl>

              {selectedRequest.description && (
                <section className="media-dialog-brief">
                  <h4>About this request</h4>
                  <p>{selectedRequest.description}</p>
                </section>
              )}

              {selectedRequest.status !== 'DELIVERED' && (showAssignForm ? (
                <AssignmentForm
                  key={selectedRequest.id}
                  token={token}
                  request={selectedRequest}
                  onCancel={() => setShowAssignForm(false)}
                  onSaved={(saved) => {
                    setSelectedRequest((prev) => (prev ? { ...prev, ...saved } : null));
                    setShowAssignForm(false);
                  }}
                />
              ) : (
                <button type="button" className="btn btn-outline media-dialog-assign-open" onClick={() => setShowAssignForm(true)}>
                  <MapPin size={14} />Assign studio &amp; schedule
                </button>
              ))}

              {showQuoteForm && (
                <div className="media-dialog-quote">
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
                  {quoteOptions.error && <p className="media-dialog-error" role="alert">{quoteOptions.error.message}</p>}
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!selectedPriceItemId || quoteRequest.isPending}
                    onClick={handleQuote}
                  >
                    {quoteRequest.isPending ? 'Creating…' : 'Issue quote'}
                  </button>
                  {quoteRequest.error && <p className="media-dialog-error" role="alert">{quoteRequest.error.message}</p>}
                </div>
              )}

              {showDeliverForm && (
                <div className="media-dialog-quote">
                  <label>Delivery links</label>
                  {deliveryLinks.map((link, index) => (
                    <div key={index} style={{ display: 'grid', gap: 8, marginBottom: 8 }}>
                      <input
                        value={link.name}
                        maxLength={200}
                        placeholder="File name (optional)"
                        onChange={(event) => {
                          const next = [...deliveryLinks];
                          next[index] = { ...next[index], name: event.target.value };
                          setDeliveryLinks(next);
                        }}
                      />
                      <input
                        value={link.url}
                        maxLength={2048}
                        placeholder="https://..."
                        onChange={(event) => {
                          const next = [...deliveryLinks];
                          next[index] = { ...next[index], url: event.target.value };
                          setDeliveryLinks(next);
                        }}
                      />
                    </div>
                  ))}
                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => setDeliveryLinks((prev) => [...prev, EMPTY_DELIVERY_LINK])}
                    >
                      Add another link
                    </button>
                    {deliveryLinks.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => setDeliveryLinks((prev) => prev.slice(0, -1))}
                      >
                        Remove last
                      </button>
                    )}
                  </div>
                  <label htmlFor="media-delivery-note">Note to submitter</label>
                  <textarea
                    id="media-delivery-note"
                    rows={3}
                    maxLength={2000}
                    value={deliveryNote}
                    placeholder="Add a note or delivery instructions"
                    onChange={(event) => setDeliveryNote(event.target.value)}
                  />
                  <p className="live-note">Add at least one link or a note before delivering.</p>
                  {deliverRequest.error && <p className="media-dialog-error" role="alert">{deliverRequest.error.message}</p>}
                  <div>
                    <button type="button" className="btn btn-outline" onClick={() => setShowDeliverForm(false)}>Cancel</button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={deliverRequest.isPending || (!deliveryLinks.some((l) => l.url.trim()) && !deliveryNote.trim())}
                      onClick={handleDeliver}
                    >
                      {deliverRequest.isPending ? 'Delivering…' : 'Send delivery'}
                    </button>
                  </div>
                </div>
              )}

              {selectedStep?.blockedReason && (
                <p className="media-dialog-blocked">
                  <Lock size={15} aria-hidden="true" />
                  {selectedStep.blockedReason}
                </p>
              )}
              {updateStatus.error && (
                <p className="media-dialog-error" role="alert">{updateStatus.error.message}</p>
              )}
              {cancelRequest.error && (
                <p className="media-dialog-error" role="alert">{cancelRequest.error.message}</p>
              )}
              {completeRequest.error && (
                <p className="media-dialog-error" role="alert">{completeRequest.error.message}</p>
              )}
            </div>

            <footer className="media-dialog-actions">
              {selectedRequest.status !== 'DELIVERED'
                && selectedRequest.quotedPriceUgx == null
                && !selectedRequest.invoiceId && (
                  <button type="button" className="btn btn-outline media-dialog-cancel" onClick={handleCancelRequest} disabled={cancelRequest.isPending}>
                    <Ban size={14} />{cancelRequest.isPending ? 'Cancelling…' : 'Cancel request'}
                  </button>
                )}
              <button type="button" className="btn btn-outline" onClick={closeRequest}>Close</button>
              {selectedRequest.quotedPriceUgx == null && !showQuoteForm && (
                <button type="button" className="btn btn-outline" onClick={() => setShowQuoteForm(true)}>
                  <FileText size={14} />Create quote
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
              {selectedRequest.status === 'DELIVERED' && completedRequestId !== selectedRequest.id && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={completeRequest.isPending}
                  onClick={() => handleComplete(selectedRequest)}
                >
                  <Check size={14} />
                  {completeRequest.isPending ? 'Completing…' : 'Mark completed'}
                </button>
              )}
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
