import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  FileText,
  LoaderCircle,
  PackageCheck,
  Sparkles,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '@/services/api-client';
import { mediaApi } from '@/services/media';
import './SubmitterMediaDeliveryPage.css';

export function SubmitterMediaDeliveryPage({ token, onUnauthorized }) {
  const { id } = useParams();
  const request = useQuery({
    queryKey: ['submitter', 'media-request', id],
    queryFn: ({ signal }) => mediaApi.getRequest(id, token, signal),
    enabled: Boolean(id && token),
  });

  useEffect(() => {
    if (request.error instanceof ApiError && request.error.status === 401) onUnauthorized?.();
  }, [onUnauthorized, request.error]);

  if (request.isPending) {
    return (
      <div className="media-delivery-page page-enter">
        <div className="media-delivery-state" role="status">
          <span className="media-delivery-state-icon"><LoaderCircle className="spin" size={22} /></span>
          <p className="eyebrow">MEDIA DELIVERY</p>
          <h1>Loading your delivery</h1>
          <p>Your request details and files will be ready in a moment.</p>
        </div>
      </div>
    );
  }
  if (request.error || !request.data) {
    return (
      <div className="media-delivery-page page-enter">
        <div className="media-delivery-state media-delivery-state--error" role="alert">
          <span className="media-delivery-state-icon"><PackageCheck size={22} /></span>
          <p className="eyebrow">DELIVERY UNAVAILABLE</p>
          <h1>We couldn’t load this request</h1>
          <p>{request.error instanceof Error ? request.error.message : 'This media request could not be loaded.'}</p>
          <Link className="btn btn-primary" to="/notifications"><ArrowLeft size={15} />Back to notifications</Link>
        </div>
      </div>
    );
  }

  const { data } = request;
  const delivered = data.status === 'DELIVERED';
  const cancelled = data.status === 'CANCELLED';
  const deliveryLinks = delivered ? data.deliveryPayload?.delivery_links ?? [] : [];
  const files = delivered ? data.deliveryPayload?.file_ids ?? [] : [];
  const currentStep = ['REQUESTED', 'SCHEDULED', 'IN_PRODUCTION', 'DELIVERED'].indexOf(data.status);
  const statusLabel = data.status.replaceAll('_', ' ').toLowerCase();

  return (
    <div className="live-page page-enter media-delivery-page">
      <Link className="media-delivery-back" to="/my-submissions"><ArrowLeft size={15} />My submissions</Link>

      <section className={`media-delivery-hero${delivered ? ' is-delivered' : ''}`} aria-labelledby="media-delivery-title">
        <div className="media-delivery-hero-copy">
          <p className="media-delivery-eyebrow"><Sparkles size={13} /> MEDIA DELIVERY <span>·</span> {data.code}</p>
          <h1 id="media-delivery-title">{data.title}</h1>
          <p className="media-delivery-summary">
            {delivered
              ? 'Your creative files are ready. Open a delivery below to view or download your work.'
              : 'Your media team is working on this request. We’ll make your delivery available here.'}
          </p>
          <span className={`media-delivery-status${delivered ? ' is-delivered' : ''}${cancelled ? ' is-cancelled' : ''}`}>
            {delivered ? <CheckCircle2 size={15} /> : <Clock3 size={15} />}
            {data.status.replaceAll('_', ' ')}
          </span>
        </div>
        <div className="media-delivery-hero-art" aria-hidden="true">
          <div className="media-delivery-art-orbit" />
          <span>{delivered ? <PackageCheck size={39} strokeWidth={1.5} /> : <Clock3 size={39} strokeWidth={1.5} />}</span>
          {delivered && <i><Check size={14} /></i>}
        </div>
      </section>

      {!cancelled && currentStep >= 0 && (
        <section className="media-delivery-progress" aria-label="Request progress">
          {[
            { label: 'Requested', index: 0 },
            { label: 'Scheduled', index: 1 },
            { label: 'In production', index: 2 },
            { label: 'Delivered', index: 3 },
          ].map((step) => {
            const complete = currentStep > step.index;
            const active = currentStep === step.index;
            return (
              <div className={`media-delivery-step${complete ? ' is-complete' : ''}${active ? ' is-current' : ''}`} key={step.label}>
                <span className="media-delivery-step-icon">
                  {complete ? <Check size={13} /> : active ? <Circle size={10} fill="currentColor" /> : <Circle size={10} />}
                </span>
                <span>{step.label}</span>
              </div>
            );
          })}
        </section>
      )}

      <div className="media-delivery-grid">
        <div className="media-delivery-main">
          {delivered && data.deliveryPayload?.note_to_submitter && (
            <section className="media-delivery-note">
              <span className="media-delivery-note-icon"><BadgeCheck size={18} /></span>
              <div>
                <p className="media-delivery-section-label">A NOTE FROM THE MEDIA TEAM</p>
                <p>{data.deliveryPayload.note_to_submitter}</p>
              </div>
            </section>
          )}

          <section className="media-delivery-card" aria-labelledby="media-delivery-files-title">
            <div className="media-delivery-card-heading">
              <span className="media-delivery-card-icon"><FileText size={18} /></span>
              <div>
                <h2 id="media-delivery-files-title">{delivered ? 'Your delivered files' : 'Delivery updates'}</h2>
                <p>{delivered ? 'Everything shared by your media team, in one place.' : 'Your files will appear here as soon as they’re ready.'}</p>
              </div>
              {delivered && deliveryLinks.length + files.length > 0 && (
                <span className="media-delivery-count">{deliveryLinks.length + files.length} {deliveryLinks.length + files.length === 1 ? 'item' : 'items'}</span>
              )}
            </div>
            {!delivered ? (
              <div className="media-delivery-empty">
                <span><Clock3 size={19} /></span>
                <div>
                  <strong>Work in progress</strong>
                  <p>Your media team is still working on this request. Delivery links will appear here when the request is delivered.</p>
                </div>
              </div>
            ) : deliveryLinks.length > 0 ? (
              <ul className="media-delivery-file-list">
                {deliveryLinks.map((entry, index) => {
                  const label = typeof entry === 'string' ? entry : entry?.label || entry?.name || `Delivery link ${index + 1}`;
                  const href = typeof entry === 'string' ? entry : entry?.url;
                  return (
                    <li key={`${label}-${index}`}>
                      <span className="media-delivery-file-icon"><FileText size={17} /></span>
                      <span className="media-delivery-file-name">{label}</span>
                      {isSafeExternalUrl(href) ? (
                        <a className="media-delivery-open" href={href} target="_blank" rel="noreferrer" aria-label={`Open ${label} in a new tab`}>
                          Open <ArrowUpRight size={15} />
                        </a>
                      ) : <span className="media-delivery-unavailable">Link unavailable</span>}
                    </li>
                  );
                })}
              </ul>
            ) : files.length > 0 ? (
              <ul className="media-delivery-file-list">
                {files.map((file, index) => (
                  <li key={`${file}-${index}`}>
                    <span className="media-delivery-file-icon"><FileText size={17} /></span>
                    <span className="media-delivery-file-name">{String(file)}</span>
                    <span className="media-delivery-unavailable">File reference</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="media-delivery-empty">
                <span><FileText size={19} /></span>
                <div>
                  <strong>No files attached yet</strong>
                  <p>The delivery is recorded, but no file links were attached to this request.</p>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="media-delivery-sidebar">
          <section className="media-delivery-card media-delivery-details">
            <p className="media-delivery-section-label">REQUEST DETAILS</p>
            <div className="media-delivery-detail">
              <span className="media-delivery-detail-icon"><FileText size={15} /></span>
              <div><small>Request code</small><strong>{data.code}</strong></div>
            </div>
            <div className="media-delivery-detail">
              <span className="media-delivery-detail-icon"><Clock3 size={15} /></span>
              <div><small>Current status</small><strong className="media-delivery-detail-status">{statusLabel}</strong></div>
            </div>
            {delivered && (
              <div className="media-delivery-detail">
                <span className="media-delivery-detail-icon"><CalendarDays size={15} /></span>
                <div>
                  <small>Delivered on</small>
                  <strong>{data.deliveredAt ? new Date(data.deliveredAt).toLocaleString() : 'Date not provided'}</strong>
                </div>
              </div>
            )}
          </section>
          <section className="media-delivery-help">
            <span className="media-delivery-help-icon"><BadgeCheck size={17} /></span>
            <div>
              <strong>Need a hand?</strong>
              <p>Check your notifications for updates from the media team.</p>
              <Link to="/notifications">View notifications <ArrowUpRight size={14} /></Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function isSafeExternalUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    return ['https:', 'http:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
