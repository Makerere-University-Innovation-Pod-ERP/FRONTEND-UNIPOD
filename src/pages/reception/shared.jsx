import { Link } from 'react-router-dom';
import { CircleAlert, Sparkles } from 'lucide-react';
import { ApiError } from '@/services/api-client';
import { formatDate } from '@/lib/presentation';
import { categoryLabel } from './helpers';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import '../notifications.css';
import './reception.css';

/**
 * Shared dark-green editorial hero banner used across all Receptionist screens,
 * matching the `.inbox-hero` layout in User Management and Notifications.
 */
export function ReceptionHero({
  id,
  eyebrow,
  title,
  description,
  metaPrimary,
  metaSecondary,
  actions = null,
  icon: Icon,
  statValue,
  statLabel,
  statIcon: StatIcon = Sparkles,
}) {
  return (
    <section className="inbox-hero reception-hero" aria-labelledby={id}>
      <div className="inbox-hero-copy">
        <p className="inbox-eyebrow">
          <Sparkles size={13} aria-hidden="true" /> {eyebrow}
        </p>
        <h1 id={id}>{title}</h1>
        {description && <p className="inbox-hero-description">{description}</p>}
        {(metaPrimary || metaSecondary) && (
          <div className="inbox-hero-meta">
            {metaPrimary && <span><i aria-hidden="true" /> {metaPrimary}</span>}
            {metaSecondary && <span>{metaSecondary}</span>}
          </div>
        )}
        {actions && <div className="inbox-hero-actions">{actions}</div>}
      </div>
      <div className="inbox-hero-art" aria-hidden="true">
        <div className="inbox-orbit inbox-orbit-one" />
        <div className="inbox-orbit inbox-orbit-two" />
        {Icon && (
          <div className="inbox-hero-bell">
            <Icon size={30} strokeWidth={1.5} />
          </div>
        )}
        {(statValue !== undefined || statLabel) && (
          <div className="inbox-float-card">
            <span className="inbox-float-icon"><StatIcon size={14} /></span>
            <span>
              <b>{statValue}</b>
              {statLabel && <small>{statLabel}</small>}
            </span>
          </div>
        )}
        <span className="inbox-spark inbox-spark-one">✦</span>
        <span className="inbox-spark inbox-spark-two">✧</span>
      </div>
    </section>
  );
}

/** Red error box with an optional "Try again" button. Shows nothing when there is no error. */
export function ErrorBanner({ error, fallback, onRetry }) {
  if (!error || (error instanceof ApiError && error.status === 401)) return null;
  return (
    <div className="api-error api-error-banner" role="alert">
      <CircleAlert size={17} />
      {error instanceof Error ? error.message : fallback}
      {onRetry && <button type="button" className="btn btn-outline" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Loading({ label, variant = 'list', columns }) {
  return <LoadingSkeleton label={label} variant={variant} columns={columns} />;
}

export function Counter({ label, value }) {
  return <article className="live-metric"><p>{label}</p><strong>{value}</strong></article>;
}

/** The table used by Reception home and the Missing documents list. */
export function BriefTable({ items, showDueDate = false }) {
  return (
    <div className="live-table-wrap">
      <table className="live-table">
        <thead>
          <tr>
            <th>Brief</th>
            <th>Type</th>
            <th>Submitter</th>
            {showDueDate ? <th>Missing items due</th> : <th>Submitted</th>}
            <th><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <Link className="case-title" to={`/reception/briefs/${item.id}`}>
                  <b>{item.title}</b><small>{item.id}</small>
                </Link>
              </td>
              <td>{categoryLabel(item.category)}</td>
              <td>{item.submitterName}</td>
              <td>{showDueDate ? formatDate(item.dueDate) : formatDate(item.submittedAt)}</td>
              <td><Link className="btn btn-outline" to={`/reception/briefs/${item.id}`}>Open</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
