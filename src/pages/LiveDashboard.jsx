import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ClipboardCheck,
  FileText,
  Folder,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { accountFullName, useMe } from '@/hooks/useMe';
import { ApiError, backendApi } from '@/services/backend-api';
import { BLOCKING_BOOKING_STATUSES, bookingsApi } from '@/services/bookings';
import { reportsApi } from '@/services/reports';

const ugxFormatter = new Intl.NumberFormat('en-US');

function formatUgx(value) {
  return `UGX ${ugxFormatter.format(Math.round(value))}`;
}

function formatActivityTime(value) {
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

function todayIsoDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function isAbortError(reason) {
  return reason instanceof DOMException && reason.name === 'AbortError';
}

function isUnauthorizedError(reason) {
  return reason instanceof ApiError && reason.status === 401;
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard" aria-busy="true">
      <section className="overview-metric-grid" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <article className="overview-metric-card card-default" key={index}>
            <div className="flex items-start justify-between gap-2">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-8 w-8 rounded-full" />
            </div>
            <Skeleton className="mt-4 h-9 w-16" />
            <Skeleton className="mt-3 h-3 w-36 max-w-full" />
          </article>
        ))}
      </section>
      <section className="overview-middle-grid" aria-hidden="true">
        <div className="overview-panel-card">
          <div className="mb-[18px] flex justify-between gap-4">
            <div className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3 w-52 max-w-full" />
            </div>
            <Skeleton className="h-4 w-24 shrink-0" />
          </div>
          <div className="overview-pipeline-subgrid">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="overview-subbox" key={index}>
                <Skeleton className="h-3 w-20 max-w-full" />
                <Skeleton className="mt-2 h-6 w-10" />
              </div>
            ))}
          </div>
        </div>
        <div className="overview-panel-card">
          <div className="mb-4 space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-48 max-w-full" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, index) => (
              <div className="flex items-center gap-3" key={index}>
                <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="overview-bottom-grid" aria-hidden="true">
        <div className="overview-panel-card">
          <Skeleton className="mb-4 h-4 w-36" />
          <Skeleton className="mb-5 h-8 w-32" />
          <div className="flex h-12 items-end gap-1">
            {[35, 55, 45, 75, 95, 70, 85].map((height, index) => (
              <Skeleton className="flex-1 rounded" key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
          <Skeleton className="mt-4 h-3 w-56 max-w-full" />
        </div>
        <div className="overview-panel-card">
          <Skeleton className="mb-4 h-4 w-36" />
          <div className="space-y-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="space-y-2" key={index}>
                <div className="flex justify-between gap-3">
                  <Skeleton className="h-3 w-32 max-w-full" />
                  <Skeleton className="h-3 w-16 shrink-0" />
                </div>
                <Skeleton className="h-1 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <div className="overview-panel-card">
          <Skeleton className="mb-4 h-4 w-32" />
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, index) => (
              <div className="flex gap-3" key={index}>
                <Skeleton className="mt-1 h-2 w-2 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-4/5" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

const formatWeek = (weekStart) => new Date(`${weekStart}T00:00:00`)
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function LiveDashboard({
  token,
  subject,
  onUnauthorized,
}) {
  const [overview, setOverview] = useState(null);
  const [split, setSplit] = useState(null);
  const [income, setIncome] = useState(null);
  const [facilities, setFacilities] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const { data: me } = useMe(token);
  const pipelineAtAGlance = overview?.pipelineAtAGlance ?? overview?.byStage ?? {};
  const adminName = accountFullName(me)
    || (subject && !subject.includes('@') ? subject : '');

  const load = useCallback(async (signal) => {
    try {
      const data = await backendApi.dashboard(token, signal);
      setOverview(data);
      const [splitResult, incomeResult, facilitiesResult, bookingsResult] = await Promise.allSettled([
        reportsApi.studentVsPublic(token, signal),
        reportsApi.incomeTrend(token, signal),
        bookingsApi.facilities(token, signal),
        bookingsApi.list({ date: todayIsoDate(), size: 100 }, token, signal),
      ]);
      if (splitResult.status === 'fulfilled') setSplit(splitResult.value);
      else if (isUnauthorizedError(splitResult.reason)) onUnauthorized?.();
      if (incomeResult.status === 'fulfilled') setIncome(incomeResult.value);
      else if (isUnauthorizedError(incomeResult.reason)) onUnauthorized?.();
      if (facilitiesResult.status === 'fulfilled') setFacilities(facilitiesResult.value);
      else if (isUnauthorizedError(facilitiesResult.reason)) onUnauthorized?.();
      if (bookingsResult.status === 'fulfilled') setBookings(bookingsResult.value.items);
      else if (isUnauthorizedError(bookingsResult.reason)) onUnauthorized?.();
    } catch (reason) {
      if (isUnauthorizedError(reason)) onUnauthorized?.();
      else if (!isAbortError(reason)) {
        setError(reason instanceof Error ? reason.message : 'Could not load the dashboard.');
      }
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const pipelineStages = [
    ['INTAKE', 'Intake'],
    ['FORWARDED', 'Forwarded to department'],
    ['UNDER_REVIEW', 'Under review'],
    ['REFINEMENT_REQUESTED', 'Refinement requested'],
    ['FURTHER_HANDLING', 'Further handling'],
    ['COMPLETED', 'Completed'],
  ];
  const pipeline = overview?.pipeline ?? pipelineAtAGlance;
  const needsAttention = overview?.needsAttention ?? [];
  const activity = overview?.recentActivity;
  const activityItems = activity?.items ?? [];
  const equipmentReturns = overview?.overdueEquipmentReturns;
  const splitData = split ?? { student: 0, general: 0, serviceRequests: 0, total: 0 };
  const activeBookings = bookings.filter((booking) => BLOCKING_BOOKING_STATUSES.includes(booking.status));
  const bookingsByFacility = activeBookings.reduce((counts, booking) => {
    counts.set(booking.facilityId, (counts.get(booking.facilityId) ?? 0) + 1);
    return counts;
  }, new Map());
  const facilityRows = facilities
    .map((facility) => ({
      id: facility.id,
      name: facility.name,
      count: bookingsByFacility.get(facility.id) ?? 0,
    }))
    .sort((first, second) => second.count - first.count)
    .slice(0, 4);
  const maxFacilityBookings = Math.max(1, ...facilityRows.map((facility) => facility.count));
  const incomeSeries = income?.series ?? [];
  const maxIncome = Math.max(1, ...incomeSeries.map((week) => week.incomeUgx));
  const metrics = overview ? [
    {
      label: 'Total submissions',
      value: overview.totalBriefs ?? 0,
      note: `${splitData.student} student · ${splitData.general} public`,
      variant: 'default',
      icon: Folder,
    },
    {
      label: 'Awaiting review',
      value: overview.waitingForReview ?? 0,
      note: 'Ready, in review or resubmitted',
      variant: 'default',
      icon: FileText,
    },
    {
      label: 'Improvement requested',
      value: overview.needingImprovement ?? 0,
      note: 'Updated information requested',
      variant: 'forest',
      icon: ClipboardCheck,
    },
    {
      label: 'Completed this month',
      value: overview.completedThisMonth ?? 0,
      note: 'Entered completion this month',
      variant: 'default',
      icon: CircleCheck,
    },
    {
      label: 'Bookings today',
      value: bookings.length,
      note: `${facilities.length} facilities on record`,
      variant: 'default',
      icon: Calendar,
    },
  ] : [];

  return (
    <div className="page-enter dashboard-page" style={{ maxWidth: '1440px', margin: '0 auto', paddingBottom: '32px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '24px', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontFamily: 'var(--mak-font-display)', fontSize: '34px', fontWeight: 400, color: 'var(--dashboard-ink)', letterSpacing: '-0.02em', margin: '0 0 6px', lineHeight: 1.15 }}>
            Good morning{adminName ? `, ${adminName}` : ''}.
          </h1>
          <p style={{ color: 'var(--dashboard-muted)', fontSize: '13px', margin: 0 }}>
            Here&apos;s what&apos;s moving across the innovation pipeline and UniPod operations today.
          </p>
        </div>
      </div>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      {loading && !overview ? (
        <DashboardSkeleton />
      ) : overview ? (
        <>
          <section className="overview-metric-grid" aria-label="Key Performance Indicators">
            {metrics.map((metric) => {
              const Icon = metric.icon;
              const special = metric.variant !== 'default';
              return (
                <article key={metric.label} className={`overview-metric-card card-${metric.variant}`}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: special ? '#ffffff' : 'var(--mak-silver-700)' }}>{metric.label}</span>
                    <span style={{ width: '32px', height: '32px', borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0, background: special ? 'rgba(255,255,255,.12)' : 'var(--mak-green-tint)', color: special ? '#fff' : 'var(--mak-green-600)' }}><Icon size={15} /></span>
                  </div>
                  <strong style={{ fontSize: '34px', fontWeight: 700, lineHeight: 1, letterSpacing: '-0.02em', color: special ? '#fff' : 'var(--mak-black-900)' }}>{metric.value}</strong>
                  <small style={{ fontSize: '12px', color: special ? '#ffffff' : 'var(--mak-silver-700)' }}>{metric.note}</small>
                </article>
              );
            })}
          </section>
          <section className="overview-middle-grid" aria-label="Operations pipeline and action items">
            <div className="overview-panel-card pipeline-panel-card">
              <div className="pipeline-panel-heading">
                <div>
                  <h2>Pipeline at a glance</h2>
                  <p>A flexible guide, not a fixed sequence.</p>
                </div>
              </div>
              <div className="overview-pipeline-subgrid pipeline-stage-grid">
                {pipelineStages.map(([key, label], index) => (
                  <div className={`pipeline-tile overview-subbox pipeline-stage pipeline-stage-${index + 1}`} key={key}>
                    <span className="pipeline-stage-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="pipeline-stage-label">{label}</span>
                    <div className="pipeline-stage-value">
                      <b>{String(pipeline[key] ?? 0)}</b>
                      <span className="pipeline-stage-track"><i /></span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="pipeline-panel-footer">
                <div className="pipeline-legend" aria-label="Project types">
                  <span><i className="pipeline-legend-blue" />{splitData.student} student projects</span>
                  <span><i className="pipeline-legend-gold" />{splitData.general} general innovations</span>
                </div>
                <Link to="/submissions" className="pipeline-configure-link">
                  Configure pathway <ArrowRight size={13} />
                </Link>
              </div>
            </div>
            <div className="overview-panel-card overview-attention-card">
              <div style={{ marginBottom: '14px' }}>
                <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--dashboard-ink)', margin: '0 0 3px' }}>Needs attention</h2>
                <p style={{ fontSize: '12px', color: 'var(--dashboard-muted)', margin: 0 }}>
                  {needsAttention.length
                    ? `${needsAttention.length} items with an open next step`
                    : 'No stale items right now'}
                </p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {needsAttention.length ? needsAttention.slice(0, 5).map((item, index) => (
                  <Link to={`/submissions/${item.id}`} key={item.id} style={{ display: 'flex', alignItems: 'center', width: '100%', padding: '9px 10px', borderRadius: '10px', textDecoration: 'none', color: 'inherit' }}>
                    <span style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--dashboard-positive-bg)', color: 'var(--dashboard-positive)', fontSize: '11px', fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0, marginRight: '12px' }}>{String(index + 1).padStart(2, '0')}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: 'block', fontSize: '13px', color: 'var(--dashboard-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</b>
                      <small style={{ display: 'block', fontSize: '11px', color: 'var(--dashboard-muted)', marginTop: '2px' }}>{item.reason}</small>
                    </span>
                    <ChevronRight size={15} style={{ color: 'var(--dashboard-muted)', flexShrink: 0 }} />
                  </Link>
                )) : (
                  <p className="overview-attention-empty" style={{ fontSize: '12px', color: 'var(--dashboard-muted)' }}>
                    Cases left untouched for more than 14 days will appear here.
                  </p>
                )}
              </div>
            </div>
          </section>
          <section className="overview-bottom-grid" aria-label="Financials, facilities, and activity">
            <div className="overview-panel-card overview-income-card">
              <div className="overview-income-heading">
                <h2>Confirmed income</h2>
                <span>12 weeks</span>
              </div>
              <div className="overview-income-total">
                {income ? formatUgx(income.totalUgx) : 'Unavailable'}
              </div>
              <div
                className="overview-income-chart"
                role="img"
                aria-label={income
                  ? `Confirmed income for the last ${income.weeks} weeks: ${formatUgx(income.totalUgx)}`
                  : 'Income trend is unavailable.'}
              >
                {incomeSeries.map((week) => (
                  <div
                    key={week.weekStart}
                    title={`Week of ${week.weekStart}: ${formatUgx(week.incomeUgx)}`}
                    className={`overview-income-bar${week.incomeUgx ? ' is-positive' : ''}`}
                    style={{ height: `${Math.max(2, (week.incomeUgx / maxIncome) * 100)}%` }}
                  />
                ))}
              </div>
              {incomeSeries.length > 1 && (
                <div className="overview-income-axis" aria-hidden="true">
                  {[0, Math.floor((incomeSeries.length - 1) / 2), incomeSeries.length - 1].map((index) => (
                    <span key={index}>{formatWeek(incomeSeries[index].weekStart)}</span>
                  ))}
                </div>
              )}
              <p className="overview-income-caption">
                {income ? `${income.weeks} weeks of verified payments` : 'Income trend is unavailable.'}
              </p>
            </div>
            <div className="overview-panel-card">
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--dashboard-ink)', margin: '0 0 14px' }}>Facilities right now</h2>
              {facilityRows.length ? facilityRows.map((facility) => (
                <div key={facility.id} style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '5px' }}>
                    <b style={{ color: 'var(--dashboard-ink)' }}>{facility.name}</b>
                    <span style={{ color: 'var(--dashboard-muted)' }}>{facility.count} {facility.count === 1 ? 'booking' : 'bookings'}</span>
                  </div>
                  <div style={{ height: '5px', borderRadius: '999px', background: 'var(--dashboard-border)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${(facility.count / maxFacilityBookings) * 100}%`, background: facility.count ? 'var(--dashboard-positive)' : 'transparent', borderRadius: '999px' }} />
                  </div>
                </div>
              )) : (
                <p style={{ fontSize: '12px', color: 'var(--dashboard-muted)', margin: 0 }}>No facilities configured.</p>
              )}
            </div>
            <div className="overview-panel-card">
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--dashboard-ink)', margin: '0 0 14px' }}>Recent activity</h2>
              {activity?.availability === 'AVAILABLE' && activityItems.length ? activityItems.slice(0, 5).map((item) => (
                <div key={`${item.occurredAt}-${item.actor}-${item.summary}`} style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--dashboard-positive)', marginTop: '5px', flexShrink: 0 }} />
                  <div style={{ fontSize: '12px', lineHeight: 1.45 }}>
                    <b style={{ color: 'var(--dashboard-ink)' }}>{item.actor}</b>{' '}
                    <span style={{ color: 'var(--dashboard-ink)' }}>{item.action}</span>{' '}
                    <b style={{ color: 'var(--dashboard-ink)' }}>{item.summary}</b>
                    <div style={{ fontSize: '11px', color: 'var(--dashboard-muted)', marginTop: '2px' }}>{formatActivityTime(item.occurredAt)}</div>
                  </div>
                </div>
              )) : (
                <p style={{ fontSize: '12px', color: 'var(--dashboard-muted)', margin: 0 }}>
                  {activity?.availability === 'AVAILABLE'
                    ? 'No recent activity.'
                    : activity?.reason ?? 'Recent activity is unavailable.'}
                </p>
              )}
              {equipmentReturns && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--dashboard-border)', fontSize: '12px' }}>
                  <span style={{ color: 'var(--dashboard-muted)' }}>Overdue equipment returns</span>
                  <b style={{ color: 'var(--dashboard-ink)' }}>
                    {equipmentReturns.availability === 'AVAILABLE'
                      ? equipmentReturns.overdueCount ?? 0
                      : 'Not configured'}
                  </b>
                </div>
              )}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
