import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CircleAlert,
  CircleHelp,
  Clock,
  RotateCw,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PageGuide, usePageGuide } from '@/components/PageGuide';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import { useAcceptRevision, useRefinementQueue } from '@/hooks/useCoordinator';
import { ApiError } from '@/services/api-client';
import { formatDate } from '@/lib/presentation';
import { calendarDaysUntil, deadlineLabel } from '@/lib/case-status';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import './coordinator.css';
import './CoordinatorImprovementsPage.css';

/**
 * Innovation Coordinator — ideas being improved (Assignment 2, page 3).
 *
 * The actionable refinement queue: briefs waiting on the submitter or ready
 * for the coordinator to accept a submitted revision.
 */

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'within', label: 'Within deadline' },
  { id: 'overdue', label: 'Overdue' },
];

const COORDINATOR_IMPROVEMENTS_GUIDE_KEY = 'coordinator-improvements-guide-dismissed';
const COORDINATOR_IMPROVEMENTS_GUIDE_STEPS = [
  {
    target: '#improvement-search',
    title: 'Search refinements',
    description: 'Find a brief by its title or reference when you need to follow up on a specific idea.',
  },
  {
    target: '#coordinator-improvement-filters',
    title: 'Filter by deadline',
    description: 'Focus the queue on briefs that are within their deadline or already overdue.',
  },
  {
    target: '#coordinator-improvement-queue',
    title: 'Open an improvement request',
    description: 'Open a case to see the changes requested from the submitter and the agreed deadline.',
  },
];

const TONE_ICON = {
  overdue: TriangleAlert,
  attention: Clock,
  neutral: CalendarClock,
  none: CalendarClock,
};

const STATE_LABELS = {
  READY_TO_ACCEPT: 'Ready to accept',
  WAITING_FOR_SUBMITTER: 'Waiting for submitter',
  NEEDS_REQUEST: 'Needs a request',
};

export function CoordinatorImprovementsPage({ token, onUnauthorized }) {
  const query = useRefinementQueue(token);
  const accept = useAcceptRevision(token);
  const { data, isLoading, error } = query;
  const [filterId, setFilterId] = useState('all');
  const [search, setSearch] = useState('');
  const [acceptingId, setAcceptingId] = useState('');
  const [acceptError, setAcceptError] = useState('');
  const guide = usePageGuide({
    storageKey: COORDINATOR_IMPROVEMENTS_GUIDE_KEY,
    steps: COORDINATOR_IMPROVEMENTS_GUIDE_STEPS,
    ready: !isLoading,
  });

  const unauthorized = error instanceof ApiError && error.status === 401;

  useEffect(() => {
    if (unauthorized) onUnauthorized();
  }, [unauthorized, onUnauthorized]);

  const cases = useMemo(() => data?.items ?? [], [data]);
  const counters = data?.counters ?? null;

  const overdueCount = cases.filter(isOverdueByDeadline).length;
  const readyCount = counters?.readyToAccept ?? cases.filter((item) => item.state === 'READY_TO_ACCEPT').length;

  async function handleAccept(item) {
    setAcceptError('');
    if (item.latestRevisionId == null) {
      setAcceptError('This case has no submitted revision to accept yet.');
      return;
    }
    setAcceptingId(item.id);
    try {
      await accept.mutateAsync({ id: item.id, revisionId: item.latestRevisionId });
    } catch (reason) {
      setAcceptError(reason instanceof Error ? reason.message : 'Could not accept the revision.');
    } finally {
      setAcceptingId('');
    }
  }

  const term = search.trim().toLowerCase();
  const visible = cases.filter((item) => {
    const matchesFilter =
      filterId === 'all' ||
      (filterId === 'overdue' ? isOverdueByDeadline(item) : !isOverdueByDeadline(item));
    if (!matchesFilter) return false;
    if (!term) return true;
    return (
      item.title.toLowerCase().includes(term) ||
      item.id.toLowerCase().includes(term) ||
      (item.code ?? '').toLowerCase().includes(term)
    );
  });

  const filtering = Boolean(term) || filterId !== 'all';

  return (
    <div className="live-page page-enter coordinator-improvements-page">
      <PageHeroBanner
        id="coordinator-improvements-title"
        className="coordinator-hero"
        eyebrow="COORDINATOR · REFINEMENT"
        title={<>Ideas being <em>improved.</em></>}
        description="Briefs waiting on an improved version from the submitter."
        metaPrimary={isLoading ? 'Loading queue' : `${cases.length} awaiting improvement`}
        metaSecondary={`${readyCount} ready to accept · ${overdueCount} overdue`}
        icon={CalendarClock}
        statValue={isLoading ? '—' : cases.length}
        statLabel="in refinement"
        actions={(
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  ref={guide.triggerRef}
                  type="button"
                  aria-label="How to use this page"
                  className={`btn btn-outline inbox-hero-guide-trigger${guide.dismissed ? ' is-compact' : ''}`}
                  onClick={guide.openGuide}
                >
                  <CircleHelp size={15} aria-hidden="true" />
                  <span className="guide-trigger-label">How to use this page</span>
                </button>
              </TooltipTrigger>
              <TooltipContent
                className="page-guide-trigger-tooltip"
                side="bottom"
                align="start"
                sideOffset={8}
                collisionPadding={12}
              >
                Open a guided walkthrough of searching, filtering, and opening refinement requests.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      />

      {error && !unauthorized && (
        <div className="api-error api-error-banner" role="alert">
          <CircleAlert size={17} />
          <span>
            {error instanceof Error ? error.message : 'Could not load the improvement queue.'}
          </span>
          <button type="button" className="btn btn-outline" onClick={() => void query.refetch()}>
            <RotateCw size={14} /> Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <LoadingSkeleton label="Loading briefs being improved…" variant="metrics-list" />
      ) : (
        <>
          <section className="live-metrics" aria-label="Improvement queue summary">
            <Metric label="In this queue" value={cases.length} note="Awaiting an improved version" tone="total" />
            <Metric label="Ready to accept" value={readyCount} note="Submitter has responded" tone="ready" />
            <Metric label="Overdue" value={overdueCount} note="Past the agreed date" tone="overdue" />
          </section>

          {acceptError && (
            <div className="api-error api-error-banner" role="alert">
              <CircleAlert size={17} />
              <span>{acceptError}</span>
            </div>
          )}

          <section id="coordinator-improvement-queue" className="live-panel">
            <div className="coordinator-queue-toolbar">
              <div className="coordinator-search">
                <label className="visually-hidden" htmlFor="improvement-search">
                  Search by title or reference
                </label>
                <Search size={15} aria-hidden="true" />
                <input
                  id="improvement-search"
                  type="search"
                  value={search}
                  placeholder="Search by title or reference…"
                  onChange={(event) => setSearch(event.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    className="coordinator-search-clear"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div id="coordinator-improvement-filters" className="coordinator-queue-filters" role="group" aria-label="Filter by deadline">
                {FILTERS.map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    className="coordinator-filter"
                    aria-pressed={filter.id === filterId}
                    onClick={() => setFilterId(filter.id)}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="coordinator-result-count" role="status">
              {visible.length} of {cases.length} {cases.length === 1 ? 'case' : 'cases'}
            </p>

            {visible.length ? (
              <ul className="coordinator-improvement-list">
                {visible.map((item) => (
                  <ImprovementCard
                    key={item.id}
                    item={item}
                    accepting={acceptingId === item.id}
                    onAccept={() => void handleAccept(item)}
                  />
                ))}
              </ul>
            ) : (
              <div className="coordinator-empty-block">
                <p className="live-empty">
                  {cases.length === 0
                    ? 'No briefs are waiting on an improved version.'
                    : 'No cases match this search or filter.'}
                </p>
                {filtering && cases.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setSearch('');
                      setFilterId('all');
                    }}
                  >
                    Clear search and filters
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
      <PageGuide guide={guide} steps={COORDINATOR_IMPROVEMENTS_GUIDE_STEPS} label="Coordinator" titleId="coordinator-improvements-tour" />
    </div>
  );
}

function isOverdueByDeadline(item) {
  const days = calendarDaysUntil(item.dueDate);
  return days !== null && days < 0;
}

function ImprovementCard({ item, accepting, onAccept }) {
  const deadline = deadlineLabel(item.dueDate);
  const ToneIcon = TONE_ICON[deadline.tone] ?? CalendarClock;
  const ready = item.state === 'READY_TO_ACCEPT';

  return (
    <li>
      <article className={`coordinator-improvement tone-${deadline.tone}${ready ? ' is-ready' : ''}`}>
        <div className="coordinator-improvement-main">
          <h2>{item.title}</h2>
          <p className="coordinator-improvement-ref">
            {item.id} · {item.code || 'Uncoded'}
          </p>
          <dl className="coordinator-improvement-meta">
            <div>
              <dt>Status</dt>
              <dd>{STATE_LABELS[item.state] ?? item.state}</dd>
            </div>
            <div>
              <dt>Refinement cycle</dt>
              <dd>{item.cycle ?? '—'}</dd>
            </div>
            <div>
              <dt>Due</dt>
              <dd>{item.dueDate ? formatDate(item.dueDate) : 'Not set'}</dd>
            </div>
            <div>
              <dt>Current version</dt>
              <dd>v{item.versions}</dd>
            </div>
          </dl>
        </div>
        <div className="coordinator-improvement-side">
          <span className={`coordinator-deadline deadline-${deadline.tone}`}>
            <ToneIcon size={13} aria-hidden="true" />
            {deadline.label}
          </span>
          {ready && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={accepting}
              onClick={onAccept}
            >
              {accepting ? <RotateCw size={15} className="spin" aria-hidden="true" /> : null}
              Accept revision
            </button>
          )}
          <Link className="btn btn-outline" to={`/coordinator/briefs/${item.id}/changes`}>
            Open request
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </article>
    </li>
  );
}

function Metric({ label, value, note, tone }) {
  return (
    <article className={`live-metric coordinator-improvements-metric metric-${tone}`}>
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}
