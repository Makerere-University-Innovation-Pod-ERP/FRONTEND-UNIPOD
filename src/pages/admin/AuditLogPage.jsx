import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  CircleAlert,
  CircleHelp,
  Download,
  History,
  Search,
  X,
} from 'lucide-react';
import { ApiError, backendApi } from '@/services/backend-api';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import '../../components/PageGuide.css';
import './AuditLogPage.css';

const AUDIT_LOG_GUIDE_KEY = 'admin-audit-log-guide-dismissed';
const AUDIT_LOG_GUIDE_STEPS = [
  {
    target: '#audit-log-search-panel',
    title: 'Search and filter events',
    description: 'Use search, action, outcome, and date range filters to narrow audit activity to exactly what you need.',
  },
  {
    target: '#audit-log-active-filters',
    fallback: '#audit-log-search-panel',
    title: 'Manage active filters',
    description: 'Review applied filters, remove one quickly, or clear all to return to the full activity stream.',
  },
  {
    target: '#audit-log-results-panel',
    title: 'Review activity records',
    description: 'Compare timestamp, actor, action, resource, and outcome to investigate what changed and when.',
  },
  {
    target: '#audit-log-export-button',
    title: 'Export the current view',
    description: 'Download the currently visible result page as CSV for reporting, handover, or compliance review.',
  },
];

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function formatDetailLabel(value) {
  const label = value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return label ? `${label[0].toUpperCase()}${label.slice(1)}` : value;
}

function formatDetailValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

function formatDateParts(value) {
  if (!value) return { date: '—', time: '' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: value, time: '' };
  return {
    date: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    time: date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
  };
}

function dateInputValue(date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
}

function dateFromInput(value) {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day);
}

function formatRangeDate(value) {
  const date = dateFromInput(value);
  return date
    ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Select date';
}

function dateRangeFor(days) {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  return { from: dateInputValue(start), to: dateInputValue(end) };
}

function actorInitials(value) {
  const parts = String(value ?? 'System').trim().split(/[\s._@-]+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'S';
}

function entryKey(item, index) {
  return item.id ?? `${item.occurredAt ?? item.timestamp ?? item.createdAt ?? 'entry'}-${index}`;
}

function csvCell(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

export function AuditLogPage({ token, onUnauthorized }) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [outcome, setOutcome] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [dateRangeOpen, setDateRangeOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [guideOpen, setGuideOpen] = useState(
    () => window.localStorage.getItem(AUDIT_LOG_GUIDE_KEY) !== 'true',
  );
  const [guideDismissed, setGuideDismissed] = useState(
    () => window.localStorage.getItem(AUDIT_LOG_GUIDE_KEY) === 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const guideTriggerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    backendApi.auditLogs(token, { page, size: 25, q: search, action, outcome, from, to }, controller.signal)
      .then(setResult)
      .catch((reason) => {
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setError(reason instanceof Error ? reason.message : 'Could not load audit logs.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, page, search, action, outcome, from, to, onUnauthorized]);

  const items = useMemo(() => {
    if (!result) return [];
    return result.items ?? result.content ?? result.entries ?? result.auditLogs ?? (Array.isArray(result) ? result : []);
  }, [result]);

  const actions = useMemo(() => [...new Set(items.map((item) => item.action).filter(Boolean))].sort(), [items]);
  const totalElements = result?.totalElements ?? result?.total ?? items.length;
  const totalPages = result?.totalPages ?? 1;
  const activeFilters = [
    search && { key: 'search', label: `Search: ${search}`, clear: () => { setSearch(''); setQuery(''); } },
    action && { key: 'action', label: `Action: ${action.replaceAll('_', ' ')}`, clear: () => setAction('') },
    outcome && { key: 'outcome', label: `Outcome: ${outcome.toLowerCase()}`, clear: () => setOutcome('') },
    from && { key: 'from', label: `From: ${from}`, clear: () => setFrom('') },
    to && { key: 'to', label: `To: ${to}`, clear: () => setTo('') },
  ].filter(Boolean);

  function submitSearch(event) {
    event.preventDefault();
    setPage(0);
    setSearch(query.trim());
  }

  function exportCsv() {
    const rows = [
      ['Timestamp', 'Actor', 'Action', 'Summary', 'Resource type', 'Resource ID', 'Outcome', 'IP address'],
      ...items.map((item) => [
        item.occurredAt ?? item.timestamp ?? item.createdAt,
        item.actor ?? item.user ?? item.subject,
        item.action,
        item.summary ?? item.description,
        item.resourceType,
        item.resourceId,
        item.outcome,
        item.ipAddress,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function resetFilters() {
    setQuery('');
    setSearch('');
    setAction('');
    setOutcome('');
    setFrom('');
    setTo('');
    setPage(0);
  }

  function applyDatePreset(days) {
    const range = dateRangeFor(days);
    setFrom(range.from);
    setTo(range.to);
    setPage(0);
  }

  function clearDateRange() {
    setFrom('');
    setTo('');
    setPage(0);
  }

  useLayoutEffect(() => {
    if (!guideOpen || loading) return undefined;

    const step = AUDIT_LOG_GUIDE_STEPS[guideStep];
    const target = document.querySelector(step.target)
      ?? (step.fallback ? document.querySelector(step.fallback) : null);
    if (!target) return undefined;

    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
    }

    const updateSpotlight = () => {
      const bounds = target.getBoundingClientRect();
      const left = Math.min(Math.max(8, bounds.left - 7), window.innerWidth - 16);
      const top = Math.min(Math.max(8, bounds.top - 7), window.innerHeight - 16);
      const right = Math.max(left + 1, Math.min(window.innerWidth - 8, bounds.right + 7));
      const bottom = Math.max(top + 1, Math.min(window.innerHeight - 8, bounds.bottom + 7));
      const popoverWidth = Math.max(1, Math.min(380, window.innerWidth - 32));
      const popoverHeight = 230;
      const popoverTop = bottom + popoverHeight + 16 <= window.innerHeight
        ? bottom + 16
        : Math.max(16, top - popoverHeight - 16);
      const popoverLeft = Math.min(
        Math.max(16, left),
        Math.max(16, window.innerWidth - popoverWidth - 16),
      );
      setSpotlightRect({
        left,
        top,
        right,
        bottom,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        popoverLeft,
        popoverTop,
        popoverWidth,
      });
    };

    updateSpotlight();
    window.addEventListener('resize', updateSpotlight);
    document.addEventListener('scroll', updateSpotlight, true);
    return () => {
      window.removeEventListener('resize', updateSpotlight);
      document.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [guideOpen, guideStep, loading]);

  useEffect(() => {
    if (guideOpen && spotlightRect) {
      document.querySelector('.page-guide__next')?.focus();
    }
  }, [guideOpen, guideStep, spotlightRect]);

  function closeGuide() {
    window.localStorage.setItem(AUDIT_LOG_GUIDE_KEY, 'true');
    setGuideDismissed(true);
    setGuideOpen(false);
    setSpotlightRect(null);
    guideTriggerRef.current?.focus();
  }

  function openGuide() {
    setGuideStep(0);
    setGuideOpen(true);
  }

  function moveGuide(direction) {
    const nextStep = guideStep + direction;
    if (nextStep < 0) return;
    if (nextStep >= AUDIT_LOG_GUIDE_STEPS.length) {
      closeGuide();
      return;
    }
    setGuideStep(nextStep);
  }

  return (
    <div className="live-page page-enter audit-log-page">
      <div className="live-page-heading">
        <div>
          <p className="eyebrow">PLATFORM · SECURITY</p>
          <h1>Audit Log</h1>
          <p>Trace account, configuration, submission, and access activity across UniPod.</p>
        </div>
        <div className="audit-log-heading-actions">
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  ref={guideTriggerRef}
                  type="button"
                  aria-label="How to use this page"
                  className={`btn btn-outline audit-log-guide-trigger${guideDismissed ? ' is-compact' : ''}`}
                  onClick={openGuide}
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
                Open a walkthrough for filtering, reviewing, and exporting audit activity.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <button
            id="audit-log-export-button"
            className="btn btn-outline"
            type="button"
            title="Exports the current page of results"
            disabled={loading || items.length === 0}
            onClick={exportCsv}
          >
            <Download size={15} />Export CSV
          </button>
        </div>
      </div>

      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}

      <section className="live-panel audit-log-panel">
        <form id="audit-log-search-panel" className="audit-log-filters" onSubmit={submitSearch}>
          <div className="audit-log-filter-main">
            <label className="audit-log-search">
              <Search size={16} aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search actor, action, or resource" aria-label="Search audit logs" />
            </label>
            <div className="audit-log-field">
              <span>Action</span>
              <Select value={action || '__all__'} onValueChange={(value) => { setAction(value === '__all__' ? '' : value); setPage(0); }}>
                <SelectTrigger aria-label="Action" className="audit-log-select-trigger">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="audit-log-select-content" sideOffset={6}>
                  <SelectItem value="__all__">All actions</SelectItem>
                  {actions.map((value) => (
                    <SelectItem value={value} key={value}>{value.replaceAll('_', ' ')}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="audit-log-field">
              <span>Outcome</span>
              <Select value={outcome || '__all__'} onValueChange={(value) => { setOutcome(value === '__all__' ? '' : value); setPage(0); }}>
                <SelectTrigger aria-label="Outcome" className="audit-log-select-trigger">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="audit-log-select-content" sideOffset={6}>
                  <SelectItem value="__all__">All outcomes</SelectItem>
                  <SelectItem value="SUCCESS">Success</SelectItem>
                  <SelectItem value="FAILURE">Failure</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="audit-log-filter-dates">
            <div className="audit-log-date-presets" role="group" aria-label="Quick date ranges">
              <span><CalendarDays size={14} aria-hidden="true" />Date range</span>
              {[7, 30].map((days) => {
                const range = dateRangeFor(days);
                const active = from === range.from && to === range.to;
                return (
                  <button
                    type="button"
                    aria-pressed={active}
                    key={days}
                    onClick={() => applyDatePreset(days)}
                  >
                    {days} days
                  </button>
                );
              })}
              <button type="button" aria-pressed={!from && !to} onClick={clearDateRange}>All time</button>
            </div>
            <Popover open={dateRangeOpen} onOpenChange={setDateRangeOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="audit-log-date-range-trigger"
                  aria-label="Choose audit log date range"
                  aria-haspopup="dialog"
                  aria-expanded={dateRangeOpen}
                >
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>
                    <small>Date range</small>
                    <b>{from || to ? `${formatRangeDate(from)} – ${formatRangeDate(to)}` : 'Choose dates'}</b>
                  </span>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="audit-log-date-popover" align="end" sideOffset={7}>
                <div className="audit-log-date-popover-heading">
                  <div>
                    <h3>Choose date range</h3>
                    <p>Select a start and end date for the audit log.</p>
                  </div>
                  <button
                    type="button"
                    className="audit-log-date-clear"
                    onClick={() => { clearDateRange(); }}
                  >
                    Clear
                  </button>
                </div>
                <div className="audit-log-date-range-values">
                  <div><span>From</span><b>{formatRangeDate(from)}</b></div>
                  <div><span>To</span><b>{formatRangeDate(to)}</b></div>
                </div>
                <Calendar
                  mode="range"
                  selected={{ from: dateFromInput(from), to: dateFromInput(to) }}
                  defaultMonth={dateFromInput(from) ?? new Date()}
                  onSelect={(range) => {
                    setFrom(range?.from ? dateInputValue(range.from) : '');
                    setTo(range?.to ? dateInputValue(range.to) : '');
                    setPage(0);
                  }}
                />
                <div className="audit-log-date-popover-footer">
                  <span>{from && to ? 'Date range selected' : 'Choose both dates to complete the range'}</span>
                  <button type="button" onClick={() => setDateRangeOpen(false)}>Done</button>
                </div>
              </PopoverContent>
            </Popover>
            <div className="audit-log-filter-actions">
              <button className="btn btn-primary audit-log-search-button" type="submit">Search</button>
              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button className="btn btn-outline" type="button" onClick={resetFilters}>Reset</button>
                  </TooltipTrigger>
                  <TooltipContent className="audit-log-reset-tooltip" side="top">
                    Clears the search, action, outcome, and date filters.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </form>

        {activeFilters.length > 0 && (
          <div id="audit-log-active-filters" className="audit-log-active-filters" role="group" aria-label="Active filters">
            <span className="audit-log-active-label">Filtered by</span>
            {activeFilters.map((filter) => (
              <button
                type="button"
                className="audit-log-filter-chip"
                key={filter.key}
                onClick={() => { filter.clear(); setPage(0); }}
                aria-label={`Remove ${filter.label} filter`}
              >
                {filter.label}<X size={13} aria-hidden="true" />
              </button>
            ))}
            <button type="button" className="audit-log-clear-filters" onClick={resetFilters}>Clear all</button>
          </div>
        )}

        {loading && !result
          ? (
            <div className="audit-log-skeleton" role="status" aria-label="Loading audit logs">
              <span>Loading audit activity…</span>
              {[0, 1, 2, 3].map((row) => <i key={row} />)}
            </div>
          )
          : <div id="audit-log-results-panel" className="audit-log-results" aria-busy={loading}>
            {loading && <div className="audit-log-updating" role="status">Updating results…</div>}
            <div className="audit-log-table-heading">
              <div className="audit-log-table-title">
                <span className="audit-log-table-title-icon" aria-hidden="true"><History size={17} /></span>
                <div>
                  <h2>Activity log</h2>
                  <p>Account, submission, and access events</p>
                </div>
              </div>
              <span className="audit-log-table-count">
                {totalElements} {totalElements === 1 ? 'entry' : 'entries'}
              </span>
            </div>
            <div className="live-table-wrap audit-log-table-wrap">
              <table className="live-table audit-log-table">
              <colgroup>
                <col className="audit-log-column-timestamp" />
                <col className="audit-log-column-actor" />
                <col className="audit-log-column-action" />
                <col className="audit-log-column-summary" />
                <col className="audit-log-column-resource" />
                <col className="audit-log-column-outcome" />
                <col className="audit-log-column-details" />
              </colgroup>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Summary</th>
                  <th>Resource</th>
                  <th>Outcome</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => {
                  const key = entryKey(item, index);
                  const actor = item.actor ?? item.user ?? item.subject ?? 'System';
                  const occurredAt = item.occurredAt ?? item.timestamp ?? item.createdAt;
                  const timestampParts = formatDateParts(occurredAt);
                  const normalizedOutcome = String(item.outcome ?? 'UNKNOWN').toUpperCase();
                  const outcomeClass = normalizedOutcome === 'SUCCESS'
                    ? 'audit-log-outcome-success'
                    : normalizedOutcome === 'FAILURE'
                      ? 'audit-log-outcome-failure'
                      : 'audit-log-outcome-unknown';

                  return (
                    <tr key={key} className={normalizedOutcome === 'FAILURE' ? 'audit-log-row-failure' : undefined}>
                      <td data-label="Timestamp">
                        <span className="audit-log-time">
                          <b>{timestampParts.date}</b>
                          {timestampParts.time && <small>{timestampParts.time}</small>}
                        </span>
                      </td>
                      <td data-label="Actor">
                        <span className="audit-log-actor">
                          <span className="audit-log-avatar" aria-hidden="true">{actorInitials(actor)}</span>
                          <b title={String(actor)}>{actor}</b>
                        </span>
                      </td>
                      <td data-label="Action"><span className="audit-log-action">{String(item.action ?? 'UNKNOWN').replaceAll('_', ' ')}</span></td>
                      <td data-label="Summary">
                        <span className="audit-log-summary">{item.summary ?? item.description ?? '—'}</span>
                        {item.ipAddress && <small>{item.ipAddress}</small>}
                      </td>
                      <td data-label="Resource">
                        <span className="audit-log-resource-type">{item.resourceType ?? '—'}</span>
                        {item.resourceId && <small className="audit-log-resource-id">{item.resourceId}</small>}
                      </td>
                      <td data-label="Outcome">
                        <span className={`audit-log-outcome ${outcomeClass}`}>{normalizedOutcome}</span>
                      </td>
                      <td data-label="Details">
                        <button
                          type="button"
                          className="audit-log-details-toggle"
                          aria-haspopup="dialog"
                          onClick={() => setSelectedEntry(item)}
                        >
                          Details
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {items.length === 0 && (
                  <tr className="audit-log-empty-row">
                    <td className="audit-log-empty-cell" colSpan="7">
                      <div className="audit-log-empty">
                        <History size={22} />
                        <b>No audit entries found</b>
                        <span>Try changing the search or date filters.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
              </table>
            </div>
          </div>}

        {result && (
          <div className="pagination">
            <span>Page {totalPages ? page + 1 : 0} of {totalPages}</span>
            <div>
              <button className="btn btn-outline" disabled={page <= 0 || loading} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button>
              <button className="btn btn-outline" disabled={page + 1 >= totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
            </div>
          </div>
        )}

        <Dialog
          open={Boolean(selectedEntry)}
          onOpenChange={(open) => { if (!open) setSelectedEntry(null); }}
        >
          <DialogContent className="audit-log-detail-dialog">
            {selectedEntry && (() => {
              const actor = selectedEntry.actor ?? selectedEntry.user ?? selectedEntry.subject ?? 'System';
              const occurredAt = selectedEntry.occurredAt ?? selectedEntry.timestamp ?? selectedEntry.createdAt;
              const actionLabel = String(selectedEntry.action ?? 'UNKNOWN').replaceAll('_', ' ');
              const normalizedOutcome = String(selectedEntry.outcome ?? 'UNKNOWN').toUpperCase();
              const outcomeClass = normalizedOutcome === 'SUCCESS'
                ? 'audit-log-outcome-success'
                : normalizedOutcome === 'FAILURE'
                  ? 'audit-log-outcome-failure'
                  : 'audit-log-outcome-unknown';
              const knownKeys = new Set([
                'id', 'eventId', 'actor', 'user', 'subject', 'action', 'outcome',
                'occurredAt', 'timestamp', 'createdAt', 'resourceType', 'resourceId',
                'ipAddress', 'summary', 'description',
              ]);
              const additionalDetails = Object.entries(selectedEntry).filter(([key]) => !knownKeys.has(key));

              return (
                <>
                  <DialogHeader className="audit-log-detail-header">
                    <span className="audit-log-detail-icon" aria-hidden="true"><History size={21} /></span>
                    <p className="audit-log-detail-eyebrow">SECURITY · AUDIT EVENT</p>
                    <DialogTitle className="audit-log-detail-title">Audit event details</DialogTitle>
                    <DialogDescription className="audit-log-detail-description">
                      Full record of this activity, including any additional event data.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="audit-log-detail-hero">
                    <div className="audit-log-detail-hero-meta">
                      <span className="audit-log-detail-action">{actionLabel}</span>
                      <span className={`audit-log-outcome ${outcomeClass}`}>{normalizedOutcome}</span>
                    </div>
                    <p>{selectedEntry.summary ?? selectedEntry.description ?? 'No summary provided for this event.'}</p>
                  </div>

                  <section className="audit-log-detail-section" aria-labelledby="audit-log-detail-core-heading">
                    <h3 id="audit-log-detail-core-heading">Event information</h3>
                    <dl className="audit-log-detail-grid">
                      <div><dt>Event ID</dt><dd>{selectedEntry.id ?? selectedEntry.eventId ?? '—'}</dd></div>
                      <div><dt>Actor</dt><dd>{String(actor)}</dd></div>
                      <div><dt>Timestamp</dt><dd>{formatDate(occurredAt)}</dd></div>
                      <div><dt>Resource</dt><dd>{[selectedEntry.resourceType, selectedEntry.resourceId].filter(Boolean).join(' · ') || '—'}</dd></div>
                      <div><dt>IP address</dt><dd>{selectedEntry.ipAddress ?? '—'}</dd></div>
                    </dl>
                  </section>

                  {additionalDetails.length > 0 && (
                    <section className="audit-log-detail-section" aria-labelledby="audit-log-additional-heading">
                      <h3 id="audit-log-additional-heading">Additional event data</h3>
                      <dl className="audit-log-detail-grid">
                        {additionalDetails.map(([key, value]) => (
                          <div key={key}>
                            <dt>{formatDetailLabel(key)}</dt>
                            <dd className={typeof value === 'object' && value !== null ? 'audit-log-detail-json' : undefined}>
                              {formatDetailValue(value)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  )}
                </>
              );
            })()}
          </DialogContent>
        </Dialog>
      </section>

      {guideOpen && spotlightRect && createPortal(
        <div className="page-guide" aria-label="Audit log guide">
          <div
            className="page-guide__shade"
            style={{ top: 0, left: 0, width: spotlightRect.viewportWidth, height: spotlightRect.top }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.top,
              left: 0,
              width: spotlightRect.left,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.right,
              width: spotlightRect.viewportWidth - spotlightRect.right,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.bottom,
              left: 0,
              width: spotlightRect.viewportWidth,
              height: spotlightRect.viewportHeight - spotlightRect.bottom,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__spotlight"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.left,
              width: spotlightRect.right - spotlightRect.left,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <section
            className="page-guide__card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-log-tour-title"
            aria-describedby="audit-log-tour-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                closeGuide();
                return;
              }
              if (event.key !== 'Tab') return;

              const controls = Array.from(
                event.currentTarget.querySelectorAll('button:not(:disabled)'),
              );
              const first = controls[0];
              const last = controls[controls.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
              }
            }}
            style={{
              top: spotlightRect.popoverTop,
              left: spotlightRect.popoverLeft,
              width: spotlightRect.popoverWidth,
            }}
          >
            <header className="page-guide__header">
              <span>AUDIT LOG GUIDE · {guideStep + 1} OF {AUDIT_LOG_GUIDE_STEPS.length}</span>
              <button type="button" onClick={closeGuide} aria-label="Close audit log guide">
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <h2 id="audit-log-tour-title">{AUDIT_LOG_GUIDE_STEPS[guideStep].title}</h2>
            <p id="audit-log-tour-description">{AUDIT_LOG_GUIDE_STEPS[guideStep].description}</p>
            <footer>
              <button type="button" className="page-guide__skip" onClick={closeGuide}>
                Skip guide
              </button>
              <div>
                <button
                  type="button"
                  className="page-guide__back"
                  onClick={() => moveGuide(-1)}
                  disabled={guideStep === 0}
                >
                  <ArrowLeft size={14} aria-hidden="true" />Back
                </button>
                <button type="button" className="page-guide__next" onClick={() => moveGuide(1)}>
                  {guideStep === AUDIT_LOG_GUIDE_STEPS.length - 1 ? 'Finish' : 'Next'}
                  {guideStep < AUDIT_LOG_GUIDE_STEPS.length - 1 && <ArrowRight size={14} aria-hidden="true" />}
                </button>
              </div>
            </footer>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}
