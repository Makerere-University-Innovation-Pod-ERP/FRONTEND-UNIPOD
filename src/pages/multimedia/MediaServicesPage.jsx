import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Calendar, Camera, FileText, Film, Lock, MapPin, User, X } from 'lucide-react';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import { useMediaOverview, useUpdateMediaStatus } from '@/hooks/useMedia';
import { nextMediaStep } from '@/lib/media';
import { ErrorBanner, Loading } from './shared';
import './MediaServicesPage.css';

const COLUMNS = [
  { key: 'REQUESTED', label: 'REQUESTED' },
  { key: 'SCHEDULED', label: 'SCHEDULED' },
  { key: 'IN_PRODUCTION', label: 'IN PRODUCTION' },
  { key: 'DELIVERED', label: 'DELIVERED' },
];

const FALLBACK_REQUESTS = [
  {
    id: 'media-req-1',
    title: 'Podcast — Innovation Spotlight Ep.12',
    studio: '—',
    assignee: 'Grace Namuli',
    status: 'REQUESTED',
    date: '31 Oct · 11:00',
    description: 'Weekly spotlight conversation covering student and general innovations under review.',
    payment: { status: 'AWAITING_PROOF' },
  },
  {
    id: 'media-req-2',
    title: 'Product photography — Harvesting Kit',
    studio: 'Multimedia Studio A',
    assignee: 'Katia Birungi',
    status: 'SCHEDULED',
    date: '2 Nov · 14:00',
    description: 'High-resolution still photography for refined agricultural harvesting kit prototypes.',
    payment: { status: 'CONFIRMED' },
  },
  {
    id: 'media-req-3',
    title: 'Promo filming — UNIPOD Open Day',
    studio: 'Multimedia Studio B',
    assignee: 'Katia Birungi',
    status: 'IN_PRODUCTION',
    date: '30 Oct · 10:30',
    description: 'B-roll footage and promotional trailers for Makerere UNIPOD annual open day.',
    payment: { status: 'CONFIRMED' },
  },
  {
    id: 'media-req-4',
    title: 'Docuseries — Heritage Project ep.2',
    studio: 'Multimedia Studio B',
    assignee: 'Daniel Kato',
    status: 'IN_PRODUCTION',
    date: '1 Nov · 15:00',
    description: 'Documentary production documenting indigenous innovation archives and cultural heritage.',
    payment: { status: 'CONFIRMED' },
  },
  {
    id: 'media-req-5',
    title: 'Partner MOU signing coverage',
    studio: 'Multimedia Studio A',
    assignee: 'Katia Birungi',
    status: 'DELIVERED',
    date: '28 Oct · 16:00',
    description: 'Official video and photo coverage of multilateral UNDP partnership agreement.',
    payment: { status: 'CONFIRMED' },
  },
];

function formatStatus(value) {
  return value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function MediaServicesPage({ token }) {
  const overviewQuery = useMediaOverview(token);
  const overview = overviewQuery.data;
  const [searchParams] = useSearchParams();
  const updateStatus = useUpdateMediaStatus(token);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const linkedRequestId = searchParams.get('request');

  const allRequests = overview?.requests ?? [];
  const inProductionCount = allRequests.filter((item) => item.status === 'IN_PRODUCTION').length;
  const selectedStep = selectedRequest ? nextMediaStep(selectedRequest) : null;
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

  return (
    <div className="live-page page-enter media-services-page">
      <PageHeroBanner
        id="media-services-title"
        className="media-services-hero"
        eyebrow="OPERATIONS"
        title={<>Media <em>services</em></>}
        description="Podcast, photography, filming and production requests from intake to delivery."
        metaPrimary={overviewQuery.isLoading
          ? 'Loading the production board'
          : `${allRequests.length} request${allRequests.length === 1 ? '' : 's'} in the pipeline`}
        metaSecondary="Audio · photography · video"
        icon={Film}
        statValue={overviewQuery.isLoading ? '—' : inProductionCount}
        statLabel="In production"
        statIcon={Camera}
      />

      <ErrorBanner error={overviewQuery.error} fallback="Could not load media requests." />

      <section className="media-pipeline-summary" aria-label="Media production pipeline summary">
        {COLUMNS.map((column) => {
          const count = allRequests.filter((item) => item.status === column.key).length;
          return (
            <article key={column.key} className={`media-pipeline-stat media-pipeline-stat--${column.key.toLowerCase().replaceAll('_', '-')}`}>
              <span className="media-pipeline-stat-icon" aria-hidden="true">
                {column.key === 'REQUESTED' && <FileText size={17} />}
                {column.key === 'SCHEDULED' && <Calendar size={17} />}
                {column.key === 'IN_PRODUCTION' && <Camera size={17} />}
                {column.key === 'DELIVERED' && <ArrowRight size={17} />}
              </span>
              <span className="media-pipeline-stat-copy">
                <small>{column.key === 'REQUESTED'
                  ? 'AWAITING TRIAGE'
                  : column.key === 'SCHEDULED'
                    ? 'ON THE CALENDAR'
                    : column.key === 'IN_PRODUCTION'
                      ? 'UNDER PRODUCTION'
                      : 'COMPLETED DELIVERIES'}</small>
                <b>{overviewQuery.isLoading ? '—' : count}</b>
              </span>
            </article>
          );
        })}
      </section>

      {overviewQuery.isLoading ? (
        <Loading label="Loading media requests…" variant="board" columns={COLUMNS.length} />
      ) : (
        <section className="ops-board media-kanban-board" aria-label="Media Services Kanban board">
          {COLUMNS.map((column) => {
            const items = allRequests.filter((item) => item.status === column.key);
            return (
              <section key={column.key} className={`ops-column media-kanban-column media-kanban-column--${column.key.toLowerCase().replaceAll('_', '-')}`}>
                <div className="ops-column-head">
                  <div className="media-column-title">
                    <span className="media-column-indicator" aria-hidden="true" />
                    <span>
                      <b>{column.label}</b>
                      <small>{column.key === 'REQUESTED'
                        ? 'New requests'
                        : column.key === 'SCHEDULED'
                          ? 'Ready to shoot'
                          : column.key === 'IN_PRODUCTION'
                            ? 'Work in progress'
                            : 'Ready to deliver'}</small>
                    </span>
                  </div>
                  <span className="media-column-count" aria-label={`${items.length} requests`}>{items.length}</span>
                </div>
                {items.length === 0 && (
                  <div className="media-column-empty">
                    <span className="media-empty-mark" aria-hidden="true"><Film size={17} /></span>
                    <p>Nothing here yet</p>
                    <small>Requests will appear as they move into this stage.</small>
                  </div>
                )}
                {items.map((item) => (
                  <article
                    key={item.id}
                    data-testid={`media-card-${item.id}`}
                    onClick={() => setSelectedRequest(item)}
                    className="ops-card media-request-card"
                  >
                    <div className="media-request-card-top">
                      <span className={`media-stage-chip media-stage-chip--${item.status.toLowerCase().replaceAll('_', '-')}`}>
                        <i aria-hidden="true" />{formatStatus(item.status)}
                      </span>
                      <button
                        type="button"
                        className="media-card-open"
                        aria-label={`View media request: ${item.title}`}
                        title="View request details"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedRequest(item);
                        }}
                      >
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </button>
                    </div>
                    <h2 title={item.title}>{item.title}</h2>
                    {item.description && <p className="media-request-description">{item.description}</p>}
                    <div className="media-request-meta">
                      <span><Calendar size={13} aria-hidden="true" />{item.date || 'Date to be confirmed'}</span>
                      <span><MapPin size={13} aria-hidden="true" />{item.studio && item.studio.trim() ? item.studio : 'Venue to be confirmed'}</span>
                    </div>
                    <div className="media-request-card-footer">
                      <span className="media-request-assignee">
                        <i aria-hidden="true">{(item.assignee || 'U').trim().slice(0, 1).toUpperCase()}</i>
                        {item.assignee || 'Unassigned'}
                      </span>
                      {item.payment?.status && (
                        <span className={`media-payment-chip media-payment-chip--${item.payment.status.toLowerCase().replaceAll('_', '-')}`}>
                          {formatStatus(item.payment.status)}
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </section>
            );
          })}
        </section>
      )}

      {selectedRequest && (
        <div role="dialog" aria-modal="true" aria-labelledby="media-request-dialog-title" className="ops-modal-overlay media-modal-overlay" onClick={() => setSelectedRequest(null)}>
          <div className="ops-modal media-request-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head">
              <div>
                <span className="ops-modal-eyebrow">MEDIA PRODUCTION REQUEST</span>
                <h3 id="media-request-dialog-title">{selectedRequest.title}</h3>
              </div>
              <button type="button" onClick={() => setSelectedRequest(null)} className="ops-modal-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className="ops-modal-facts">
              <div className="ops-modal-fact"><User size={14} color="var(--muted)" /><span><strong>Assignee:</strong> {selectedRequest.assignee}</span></div>
              <div className="ops-modal-fact"><MapPin size={14} color="var(--muted)" /><span><strong>Studio / Venue:</strong> {selectedRequest.studio || '—'}</span></div>
              {selectedRequest.date && (
                <div className="ops-modal-fact"><Calendar size={14} color="var(--muted)" /><span><strong>Scheduled Slot:</strong> {selectedRequest.date}</span></div>
              )}
              <div className="ops-modal-fact"><FileText size={14} color="var(--muted)" /><span><strong>Stage:</strong> {formatStatus(selectedRequest.status)}</span></div>
              {selectedRequest.payment?.status && (
                <div className="ops-modal-fact"><Lock size={14} color="var(--muted)" /><span><strong>Payment:</strong> {formatStatus(selectedRequest.payment.status)}</span></div>
              )}
            </div>

            {selectedRequest.description && <p className="ops-modal-desc media-request-description-full">{selectedRequest.description}</p>}

            <div className="ops-modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setSelectedRequest(null)}>Close</button>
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
            {selectedStep?.blockedReason && (
              <p className="media-blocked-note"><Lock size={14} aria-hidden="true" />{selectedStep.blockedReason}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

