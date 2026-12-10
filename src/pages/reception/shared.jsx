import { Link, useNavigate } from 'react-router-dom';
import { CircleAlert, Eye } from 'lucide-react';
import { ApiError } from '@/services/api-client';
import { formatDate } from '@/lib/presentation';
import { categoryLabel } from './helpers';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import './reception.css';

/**
 * Shared dark-green editorial hero banner used across all Receptionist screens,
 * matching the `.inbox-hero` layout in User Management and Notifications.
 */
export function ReceptionHero(props) {
  return <PageHeroBanner {...props} className="reception-hero" />;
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

export function Counter({ label, value, hint, icon: Icon, tone = 'green' }) {
  return (
    <article className={`reception-stat is-${tone}`}>
      <span className="reception-stat-icon" aria-hidden="true"><Icon size={20} /></span>
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  );
}

/**
 * The table used by Reception home and the Missing documents list. Clicking
 * anywhere on a row opens the brief; the View link is the keyboard target.
 */
export function BriefTable({ items, showDueDate = false }) {
  const navigate = useNavigate();
  const dateLabel = showDueDate ? 'Missing items due' : 'Submitted';

  const openRow = (event, id) => {
    // The link handles its own clicks; selecting text must not navigate.
    if (event.target.closest('a') || window.getSelection()?.toString()) return;
    navigate(`/reception/briefs/${id}`);
  };

  return (
    <div className="reception-table-wrap">
      <table className="reception-table">
        <thead>
          <tr>
            <th scope="col">Brief</th>
            <th scope="col">Type</th>
            <th scope="col">Submitter</th>
            <th scope="col">{dateLabel}</th>
            <th scope="col"><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} onClick={(event) => openRow(event, item.id)}>
              <td className="reception-cell-brief">
                <b>{item.title}</b>
                <small>{item.id}</small>
              </td>
              <td data-label="Type">
                <span className="reception-type">{categoryLabel(item.category)}</span>
              </td>
              <td data-label="Submitter">{item.submitterName}</td>
              <td data-label={dateLabel} className="reception-cell-date">
                {formatDate(showDueDate ? item.dueDate : item.submittedAt)}
              </td>
              <td className="reception-cell-action">
                <Link
                  className="reception-view-button"
                  to={`/reception/briefs/${item.id}`}
                  aria-label={`View ${item.title}`}
                >
                  <Eye size={14} aria-hidden="true" />
                  View
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
