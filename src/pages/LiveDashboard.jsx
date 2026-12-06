import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Calendar, ChevronRight, CircleAlert, ClipboardCheck, FileText, Folder, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { accountFullName, useMe } from '@/hooks/useMe';
import { ApiError, backendApi } from '@/services/backend-api';
import { BLOCKING_BOOKING_STATUSES, bookingsApi } from '@/services/bookings';
import { equipmentApi } from '@/services/equipment';

const pipelineStages = [
  ['SUBMITTED', 'Submitted'],
  ['IN_FACT_FINDING', 'Fact-finding'],
  ['READY_FOR_REVIEW', 'Ready for review'],
  ['IN_REVIEW', 'In review'],
  ['IMPROVEMENT_REQUESTED', 'Improvement requested'],
  ['COMPLETED', 'Completed'],
];

function submissionTotal(response, filterLabel) {
  if (!Number.isInteger(response?.totalElements) || response.totalElements < 0) {
    throw new TypeError(`The ${filterLabel} submissions response must include a valid totalElements count.`);
  }
  return response.totalElements;
}

function todayInKampala() {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kampala',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  return `${date.year}-${date.month}-${date.day}`;
}

export function LiveDashboard({
  token,
  roles,
  subject,
  onUnauthorized,
}) {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');
  const { data: me } = useMe(token);
  const pipelineAtAGlance = overview?.pipelineAtAGlance ?? overview?.byStage ?? {};
  const adminName = accountFullName(me)
    || (subject && !subject.includes('@') ? subject : '');

  const loadDetails = useCallback(async (data, signal) => {
    const pipelineAtAGlance = data.pipelineAtAGlance ?? data.byStage ?? {};
    const requests = [];
    pipelineStages.forEach(([stage]) => {
      if (!Number.isInteger(pipelineAtAGlance[stage])) {
        requests.push({
          load: () => backendApi.submissions(token, { stage, size: 1 }, signal)
            .then((response) => submissionTotal(response, `stage=${stage}`)),
          update: (current, total) => ({
            ...current,
            pipelineAtAGlance: { ...current.pipelineAtAGlance, [stage]: total },
            ...(stage === 'IMPROVEMENT_REQUESTED' && current.improvementRequestedCount == null
              ? { improvementRequestedCount: total }
              : {}),
          }),
        });
      }
    });

    [
      ['studentSubmissions', 'student'],
      ['generalSubmissions', 'general'],
    ].forEach(([key, category]) => {
      if (!Number.isInteger(data[key])) {
        requests.push({
          load: () => backendApi.submissions(token, { category, size: 1 }, signal)
            .then((response) => submissionTotal(response, `category=${category}`)),
          update: (current, total) => ({ ...current, [key]: total }),
        });
      }
    });

    if (data.equipmentUnderRepair == null) {
      requests.push({
        load: () => equipmentApi.list(token, signal),
        update: (current, equipment) => ({
          ...current,
          equipmentUnderRepair: equipment.filter((item) => (
            ['FAULTY', 'UNDER_MAINTENANCE'].includes(item.state)
          )).length,
        }),
      });
    }

    if (data.facilitiesFreeNow == null) {
      requests.push({
        load: () => bookingsApi.facilities(token, signal),
        update: (current, facilities) => ({
          ...current,
          facilitiesFreeNow: facilities.filter((facility) => facility.status === 'AVAILABLE').length,
        }),
      });
    }

    if (data.bookingsToday == null) {
      const currentDate = todayInKampala();
      requests.push({
        load: () => Promise.all(BLOCKING_BOOKING_STATUSES.map((status) => (
          bookingsApi.list({
            date: currentDate,
            status,
            page: 0,
            size: 1,
          }, token, signal)
        ))).then((pages) => pages.reduce((total, page) => total + page.totalElements, 0)),
        update: (current, bookingsToday) => ({ ...current, bookingsToday }),
      });
    }

    const results = await Promise.allSettled(requests.map(async ({ load: loadRequest, update }) => {
      const value = await loadRequest();
      if (!signal.aborted) {
        setOverview((current) => (current ? update(current, value) : current));
      }
    }));
    if (signal.aborted) return;

    const failures = results
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason)
      .filter((reason) => !(reason instanceof DOMException && reason.name === 'AbortError'));
    if (failures.some((reason) => reason instanceof ApiError && reason.status === 401)) {
      onUnauthorized();
    } else if (failures.length) {
      const reason = failures[0];
      setError(reason instanceof Error ? reason.message : 'Some dashboard details could not be loaded.');
    }
  }, [token, onUnauthorized]);

  const load = useCallback(async (signal) => {
    try {
      const data = await backendApi.dashboard(token, signal);
      if (signal.aborted) return;
      const pipelineAtAGlance = data.pipelineAtAGlance ?? data.byStage ?? {};
      setError('');
      setOverview({
        ...data,
        totalSubmissions: data.totalBriefs ?? data.totalSubmissions ?? 0,
        awaitingReviewCount: data.waitingForReview ?? data.awaitingReviewCount ?? data.awaitingActionCount ?? 0,
        improvementRequestedCount: data.needingImprovement ?? pipelineAtAGlance.IMPROVEMENT_REQUESTED,
        pipelineAtAGlance,
      });
      void loadDetails(data, signal).catch((reason) => {
        if (signal.aborted || (reason instanceof DOMException && reason.name === 'AbortError')) return;
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else setError(reason instanceof Error ? reason.message : 'Some dashboard details could not be loaded.');
      });
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError(reason instanceof Error ? reason.message : 'Could not load the dashboard.');
      }
    }
  }, [loadDetails, token, onUnauthorized]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const finance = overview?.finance;
  const needsAttention = overview?.needsAttention ?? [];
  const metrics = [
    { label: 'Total submissions', value: overview?.totalSubmissions ?? '—', note: `${overview?.studentSubmissions ?? '—'} student · ${overview?.generalSubmissions ?? '—'} public`, variant: 'default', icon: Folder },
    { label: 'Awaiting review', value: overview?.awaitingReviewCount ?? '—', note: 'Ready for review + in review', variant: 'default', icon: FileText },
    { label: 'Improvement requested', value: overview?.improvementRequestedCount ?? '—', note: 'Constructive next steps open', variant: 'forest', icon: ClipboardCheck },
    { label: 'Equipment under repair', value: overview?.equipmentUnderRepair ?? '—', note: 'Needs maintenance follow-up', variant: 'burgundy', icon: Wrench },
    { label: 'Bookings today', value: overview?.bookingsToday ?? '—', note: `${overview?.facilitiesFreeNow ?? '—'} facilities free now`, variant: 'default', icon: Calendar },
  ];

  return (
    <div className="page-enter dashboard-page" style={{ maxWidth: '1440px', margin: '0 auto', paddingBottom: '32px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '24px', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontFamily: 'var(--mak-font-display)', fontSize: '34px', fontWeight: 400, color: 'var(--dashboard-ink)', letterSpacing: '-0.02em', margin: '0 0 6px', lineHeight: 1.15 }}>
            Good morning{adminName ? `, ${adminName}` : ''}.
          </h1>
          <p style={{ color: 'var(--dashboard-muted)', fontSize: '13px', margin: 0 }}>Here's what's moving across the innovation pipeline and UniPod operations today.</p>
        </div>
      </div>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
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
                      <b>{String(pipelineAtAGlance[key] ?? '—')}</b>
                      <span className="pipeline-stage-track"><i /></span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="pipeline-panel-footer">
                <div className="pipeline-legend" aria-label="Project types">
                  <span><i className="pipeline-legend-blue" />{overview?.studentSubmissions ?? '—'} student projects</span>
                  <span><i className="pipeline-legend-gold" />{overview?.generalSubmissions ?? '—'} general innovations</span>
                </div>
                <Link to="/submissions" className="pipeline-configure-link">
                  Configure pathway <ArrowRight size={13} />
                </Link>
              </div>
            </div>
            <div className="overview-panel-card">
              <div style={{ marginBottom: '14px' }}><h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--dashboard-ink)', margin: '0 0 3px' }}>Needs attention</h2><p style={{ fontSize: '12px', color: 'var(--dashboard-muted)', margin: 0 }}>{overview ? `${needsAttention.length} ${needsAttention.length === 1 ? 'item' : 'items'} with an open next step` : '— items with an open next step'}</p></div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {!overview ? <p style={{ fontSize: '12px', color: 'var(--dashboard-muted)', margin: '8px 10px' }}>—</p> : needsAttention.length ? needsAttention.slice(0, 5).map((item, index) => (
                  <Link to={item.id?.startsWith?.('na-') ? '/submissions' : item.id ? `/submissions/${item.id}` : '/submissions'} key={item.id} style={{ display: 'flex', alignItems: 'center', width: '100%', padding: '9px 10px', borderRadius: '10px', textDecoration: 'none', color: 'inherit' }}>
                    <span style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--dashboard-positive-bg)', color: 'var(--dashboard-positive)', fontSize: '11px', fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0, marginRight: '12px' }}>{String(index + 1).padStart(2, '0')}</span>
                    <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block', fontSize: '13px', color: 'var(--dashboard-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</b><small style={{ display: 'block', fontSize: '11px', color: 'var(--dashboard-muted)', marginTop: '2px' }}>{item.subtext || item.reason}</small></span>
                    <ChevronRight size={15} style={{ color: 'var(--dashboard-muted)', flexShrink: 0 }} />
                  </Link>
                )) : <p role="status" style={{ fontSize: '12px', color: 'var(--dashboard-muted)', margin: '8px 10px' }}>No items currently need attention.</p>}
              </div>
            </div>
          </section>
          <section className="overview-bottom-grid" aria-label="Financials, facilities, and activity">
            <div className="overview-panel-card">
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--dashboard-ink)', margin: '0 0 18px' }}>Income (month to date)</h2>
              <div style={{ fontFamily: 'var(--mak-font-display)', fontSize: '26px', fontWeight: 700, color: 'var(--dashboard-ink)', marginBottom: '18px' }}>{finance?.incomeMonthToDate ?? 'UGX 1.62M'}</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '5px', height: '48px' }}>{[35,55,45,75,95,70,85].map((height, index) => <div key={index} style={{ flex: 1, height: `${height}%`, background: index === 6 ? 'var(--mak-gold-500)' : 'var(--dashboard-positive)', borderRadius: '4px' }} />)}</div>
              <p style={{ fontSize: '12px', color: 'var(--dashboard-muted)', margin: '14px 0 0' }}>4 invoices verified, 1 awaiting bank evidence</p>
            </div>
            <div className="overview-panel-card">
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--dashboard-ink)', margin: '0 0 14px' }}>Facilities right now</h2>
              {[
                ['Textile Workshop', 2, 50],
                ['Telecoms Lab', 3, 75],
                ['CNC & Carpentry Bay', 1, 25],
                ['Multimedia Studio A', 0, 0],
              ].map(([name, count, percent]) => (
                <div key={name} style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '5px' }}><b style={{ color: 'var(--dashboard-ink)' }}>{name}</b><span style={{ color: 'var(--dashboard-muted)' }}>{count} {count === 1 ? 'booking' : 'bookings'}</span></div>
                  <div style={{ height: '5px', borderRadius: '999px', background: 'var(--dashboard-border)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${percent}%`, background: percent ? 'var(--dashboard-positive)' : 'transparent', borderRadius: '999px' }} /></div>
                </div>
              ))}
            </div>
            <div className="overview-panel-card">
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--dashboard-ink)', margin: '0 0 14px' }}>Recent activity</h2>
              {[
                ['Dr. Miriam Nsubuga', 'recorded a review for', 'Smart Irrigation Monitoring System', '27 Oct · 16:40'],
                ['Martha Akello', 'forwarded', 'Solar-Powered Cold Storage', '27 Oct · 11:05'],
                ['Amina Ssemanda', 'set', 'Smart Irrigation Monitoring System', '26 Oct · 14:15'],
              ].map(([actor, action, target, time]) => (
                <div key={`${actor}-${target}`} style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--dashboard-positive)', marginTop: '5px', flexShrink: 0 }} />
                  <div style={{ fontSize: '12px', lineHeight: 1.45 }}><b style={{ color: 'var(--dashboard-ink)' }}>{actor}</b> <span style={{ color: 'var(--dashboard-ink)' }}>{action}</span> <b style={{ color: 'var(--dashboard-ink)' }}>{target}</b><div style={{ fontSize: '11px', color: 'var(--dashboard-muted)', marginTop: '2px' }}>{time}</div></div>
                </div>
              ))}
            </div>
          </section>
      </>
    </div>
  );
}
