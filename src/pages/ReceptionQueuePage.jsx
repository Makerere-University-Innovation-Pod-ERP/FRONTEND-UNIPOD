import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpRight, CircleAlert, Clock3, Inbox, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, backendApi } from '@/services/backend-api';
import { formatDate } from '@/lib/presentation';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';
import { ReceptionHero } from '@/pages/reception/shared';
import './ReceptionQueuePage.css';

const QUEUE_GUIDE_STEPS = [
  {
    target: '.reception-queue-page .inbox-hero',
    title: 'Your intake queue',
    description: 'This page lists draft submissions that are waiting for an intake review, so nothing sits unnoticed at the front desk.',
  },
  {
    target: '#reception-queue-summary',
    title: 'The queue at a glance',
    description: 'See how many drafts are in the queue, how many need action, and how many were updated recently.',
  },
  {
    target: '#reception-queue-list',
    title: 'Open a draft',
    description: 'Each row is one draft. Choose Open draft to review its intake details. Use Previous and Next below to move through pages.',
  },
  {
    target: '#reception-queue-refresh',
    title: 'Refresh the queue',
    description: 'Pull in the latest drafts and counts without leaving the page.',
  },
];

export function ReceptionQueuePage({
  token,
  onUnauthorized,
}) {
  const [queue, setQueue] = useState(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (signal) => {
    try {
      setQueue(await backendApi.receptionQueue(token, page, 25, signal));
      setError('');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError(reason instanceof Error ? reason.message : 'Could not load the reception queue.');
      }
    } finally {
      setLoading(false);
    }
  }, [token, page, onUnauthorized]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const guide = usePageGuide({ storageKey: 'reception-queue-guide-dismissed', steps: QUEUE_GUIDE_STEPS, ready: Boolean(queue) });

  return (
    <div className="live-page page-enter reception-queue-page">
      <ReceptionHero
        id="reception-queue-title"
        eyebrow="WORKSPACE · INTAKE"
        title={<>Reception <em>queue</em></>}
        description="Draft submissions awaiting intake review, all in one place. Keep every case moving."
        metaPrimary={queue ? `${queue.inQueueCount} in queue` : 'Queue overview'}
        metaSecondary="Review intake activity at a glance"
        icon={Inbox}
        statValue={queue?.recentlyUpdatedCount ?? '—'}
        statLabel="recent updates"
        actions={(
          <>
            <PageGuideTrigger guide={guide} tooltip="Open a guided walkthrough of the reception queue." />
            <button
              id="reception-queue-refresh"
              className="btn btn-outline reception-queue-refresh"
              type="button"
              disabled={loading}
              onClick={() => { setLoading(true); void load(); }}
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />Refresh
            </button>
          </>
        )}
      />
      {queue && <section id="reception-queue-summary" className="live-metrics reception-queue-metrics" aria-label="Reception queue summary">
        <Metric label="In queue" value={queue.inQueueCount} icon={Inbox} tone="green" />
        <Metric label="Awaiting action" value={queue.awaitingActionCount} icon={Clock3} tone="gold" />
        <Metric label="Recently updated" value={queue.recentlyUpdatedCount} icon={Activity} tone="red" />
      </section>}
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      <section id="reception-queue-list" className="live-panel reception-queue-panel">
        {loading && !queue
          ? <LoadingSkeleton label="Loading reception queue…" variant="table" />
          : queue?.items.length
            ? <>
              <div className="reception-queue-panel-heading">
                <div className="reception-queue-panel-title">
                  <span className="reception-queue-panel-icon" aria-hidden="true"><Inbox size={17} /></span>
                  <div>
                    <h2>Drafts awaiting review</h2>
                    <p>Open a submission to review its intake details.</p>
                  </div>
                </div>
                <span className="reception-queue-count">{queue.totalElements} total</span>
              </div>
              <div className="live-table-wrap reception-queue-table-wrap"><table className="live-table reception-queue-table">
              <thead><tr><th>Draft</th><th>Type</th><th>Stage</th><th>Submitted</th><th /></tr></thead>
              <tbody>{queue.items.map((item) => <tr key={item.id}>
                <td><Link className="case-title" to={`/submissions/${item.id}`}><b>{item.title}</b><small>{item.code || 'Draft · no reference yet'}</small></Link></td>
                <td><span className="reception-queue-type">{item.category === 'student' ? 'Student project' : 'General innovation'}</span></td>
                <td><span className="reception-queue-stage">{humanizeStage(item.stage)}</span></td>
                <td><span className="reception-queue-date">{formatDate(item.createdAt)}</span></td>
                <td><Link className="btn reception-queue-open" to={`/submissions/${item.id}`}>Open draft<ArrowUpRight size={14} /></Link></td>
              </tr>)}</tbody>
            </table></div>
            </>
            : queue ? (
              <div className="reception-queue-empty">
                <span aria-hidden="true"><Inbox size={22} /></span>
                <h2>The queue is clear</h2>
                <p>There are no draft submissions waiting for intake review.</p>
              </div>
            ) : null}
        {queue && <div className="pagination">
          <span>{queue.totalElements} drafts</span>
          <div>
            <button className="btn btn-outline" disabled={page <= 0 || loading} onClick={() => { setLoading(true); setPage((value) => Math.max(0, value - 1)); }}>Previous</button>
            <span>Page {queue.totalPages ? page + 1 : 0} of {queue.totalPages}</span>
            <button className="btn btn-outline" disabled={page + 1 >= queue.totalPages || loading} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</button>
          </div>
        </div>}
      </section>
      <PageGuide guide={guide} steps={QUEUE_GUIDE_STEPS} label="Reception queue" titleId="reception-queue-guide" />
    </div>
  );
}

function humanizeStage(value) {
  return String(value ?? 'Unknown')
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Metric({ label, value, icon: Icon, tone }) {
  return (
    <article className={`live-metric reception-queue-metric reception-queue-metric--${tone}`}>
      <div className="reception-queue-metric-top">
        <p>{label}</p>
        <span aria-hidden="true"><Icon size={16} /></span>
      </div>
      <strong>{value}</strong>
    </article>
  );
}
