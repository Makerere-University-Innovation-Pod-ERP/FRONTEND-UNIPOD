import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpRight, CircleAlert, Clock3, Inbox, RefreshCw, Sparkles, Workflow } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, backendApi } from '@/services/backend-api';
import { formatDate } from '@/lib/presentation';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import './notifications.css';
import './ReceptionQueuePage.css';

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

  return (
    <div className="live-page page-enter reception-queue-page">
      <section className="inbox-hero reception-queue-hero" aria-labelledby="reception-queue-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={14} aria-hidden="true" />WORKSPACE · INTAKE</p>
          <h1 id="reception-queue-title">Reception <em>queue</em></h1>
          <p className="inbox-hero-description">
            Draft submissions awaiting intake review, all in one place. Keep every case moving.
          </p>
          <div className="inbox-hero-meta">
            <span><i />{queue ? `${queue.inQueueCount} in queue` : 'Queue overview'}</span>
            <span>Review intake activity at a glance</span>
          </div>
          <div className="reception-queue-hero-actions">
            <button
              className="btn btn-outline reception-queue-refresh"
              type="button"
              disabled={loading}
              onClick={() => { setLoading(true); void load(); }}
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} aria-hidden="true" />Refresh
            </button>
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="inbox-hero-bell"><Workflow size={30} strokeWidth={1.5} /></div>
          <div className="inbox-float-card">
            <span className="inbox-float-icon"><Activity size={14} /></span>
            <span>
              <b>{queue?.recentlyUpdatedCount ?? '—'}</b>
              <small>recent updates</small>
            </span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>
      {queue && <section className="live-metrics reception-queue-metrics" aria-label="Reception queue summary">
        <Metric label="In queue" value={queue.inQueueCount} icon={Inbox} tone="green" />
        <Metric label="Awaiting action" value={queue.awaitingActionCount} icon={Clock3} tone="gold" />
        <Metric label="Recently updated" value={queue.recentlyUpdatedCount} icon={Activity} tone="red" />
      </section>}
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      <section className="live-panel reception-queue-panel">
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
