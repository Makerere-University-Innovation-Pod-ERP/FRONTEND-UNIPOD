import { useEffect, useState } from 'react';
import { CircleAlert, CircleHelp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PageGuide, usePageGuide } from '@/components/PageGuide';
import { ApiError, backendApi } from '@/services/backend-api';
import { formatDate } from '@/lib/presentation';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';

const DEPARTMENT_QUEUE_GUIDE_KEY = 'department-queue-guide-dismissed';
const DEPARTMENT_QUEUE_GUIDE_STEPS = [
  {
    target: '#department-queue-table',
    title: 'Review forwarded cases',
    description: 'Cases forwarded to your department wait here for an accept, decline, or send-back response.',
  },
  {
    target: '#department-queue-pagination',
    title: 'Page through the queue',
    description: 'Move between pages when more than one screen of cases is waiting.',
  },
];

export function DepartmentQueue({ token, onUnauthorized }) {
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const guide = usePageGuide({
    storageKey: DEPARTMENT_QUEUE_GUIDE_KEY,
    steps: DEPARTMENT_QUEUE_GUIDE_STEPS,
    ready: !loading && Boolean(result?.items.length),
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    backendApi.submissions(token, { stage: 'FORWARDED', page, size: 25 }, controller.signal)
      .then(setResult)
      .catch((reason) => {
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setError(reason instanceof Error ? reason.message : 'Could not load the department queue.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [token, page, onUnauthorized]);

  return (
    <div className="live-page page-enter">
      <div className="live-page-heading">
        <div><p className="eyebrow">FACT-FINDING OFFICER · DEPARTMENT QUEUE</p><h1>Briefs sent to my department.</h1><p>Cases forwarded here are awaiting an accept, decline, or send-back response.</p></div>
        <div className="heading-actions">
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  ref={guide.triggerRef}
                  type="button"
                  aria-label="How to use this page"
                  className={`btn btn-outline fact-finding-guide-trigger${guide.dismissed ? ' is-compact' : ''}`}
                  onClick={guide.openGuide}
                >
                  <CircleHelp size={15} aria-hidden="true" />
                  <span className="guide-trigger-label">How to use this page</span>
                </button>
              </TooltipTrigger>
              <TooltipContent
                className="page-guide-trigger-tooltip"
                side="bottom"
                align="end"
                sideOffset={8}
                collisionPadding={12}
              >
                Open a guided walkthrough of the department queue and its pages.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      <section className="live-panel">
        {loading
          ? <LoadingSkeleton label="Loading the department queue…" variant="table" />
          : result?.items.length
            ? <div id="department-queue-table" className="live-table-wrap"><table className="live-table">
              <thead><tr><th>Case</th><th>Type</th><th>Forwarded</th><th>Sector</th></tr></thead>
              <tbody>{result.items.map((item) => <tr key={item.id}>
                <td><Link className="case-title" to={`/fact-finding/department/${item.id}`}><b>{item.title}</b><small>{item.code || 'Uncoded'}</small></Link></td>
                <td>{item.category === 'student' ? 'Student project' : 'General innovation'}</td>
                <td>{item.forwardedAt ? formatDate(item.forwardedAt) : '—'}</td>
                <td>{item.responsibleSectorName || '—'}</td>
              </tr>)}</tbody>
            </table><div id="department-queue-pagination" className="pagination">
              <span>{result.totalElements} {result.totalElements === 1 ? 'case' : 'cases'}</span>
              <div><button className="btn btn-outline" disabled={page <= 0 || loading} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button><span>Page {result.totalPages ? page + 1 : 0} of {result.totalPages}</span><button className="btn btn-outline" disabled={page + 1 >= result.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</button></div>
            </div></div>
            : result && <p className="live-empty">Nothing is currently waiting for a department response.</p>}
      </section>
      <PageGuide guide={guide} steps={DEPARTMENT_QUEUE_GUIDE_STEPS} label="Department queue" titleId="department-queue-tour" />
    </div>
  );
}
