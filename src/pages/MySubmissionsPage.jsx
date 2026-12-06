import { useEffect, useState } from 'react';
import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  ClipboardList,
  Eye,
  FileText,
  GraduationCap,
  Inbox,
  Lightbulb,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, backendApi } from '@/services/backend-api';
import { formatDate, formatStage } from '@/lib/presentation';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { useSubmitterCapabilities } from '@/hooks/useSubmitter';
import './MySubmissionsPage.css';

function isSubmitterCapabilities(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.message === 'string'
    && Array.isArray(value.modules)
    && value.modules.every((module) => (
      module !== null
      && typeof module === 'object'
      && typeof module.key === 'string'
      && typeof module.label === 'string'
      && ['AVAILABLE', 'NOT_CONFIGURED'].includes(module.availability)
      && (module.reason === undefined || module.reason === null || typeof module.reason === 'string')
    ));
}

const CATEGORY_META = {
  student: { label: 'Student project', icon: GraduationCap },
  service_request: { label: 'Service request', icon: ClipboardList },
  general: { label: 'General innovation', icon: Lightbulb },
};

const CLOSED_STAGES = ['COMPLETED', 'APPROVED', 'REJECTED', 'CANCELLED'];
const FILTERS = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'action', label: 'Needs your action', match: (item) => ['AWAITING_INFORMATION', 'IMPROVEMENT_REQUESTED'].includes(item.stage) },
  { key: 'drafts', label: 'Drafts', match: (item) => item.stage === 'DRAFT' },
  { key: 'progress', label: 'In progress', match: (item) => !['DRAFT', 'AWAITING_INFORMATION', 'IMPROVEMENT_REQUESTED', ...CLOSED_STAGES].includes(item.stage) },
  { key: 'closed', label: 'Closed', match: (item) => CLOSED_STAGES.includes(item.stage) },
];

function stageTone(stage) {
  if (['AWAITING_INFORMATION', 'IMPROVEMENT_REQUESTED', 'REFINEMENT_REQUESTED', 'FURTHER_HANDLING'].includes(stage)) return 'amber';
  if (['COMPLETED', 'APPROVED'].includes(stage)) return 'green';
  if (['REJECTED', 'CANCELLED'].includes(stage)) return 'rose';
  if (stage === 'DRAFT') return 'neutral';
  return 'blue';
}

/** "Today", "3 days ago", or the date once it is older than a month. */
function relativeDay(value) {
  if (!value) return '—';
  const then = new Date(value);
  if (Number.isNaN(then.getTime())) return '—';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  then.setHours(0, 0, 0, 0);
  const days = Math.round((today - then) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 31) return `${days} days ago`;
  return formatDate(value);
}

export function MySubmissionsPage({
  token,
  onUnauthorized,
}) {
  const navigate = useNavigate();
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(0);

  // Tapping anywhere on a row opens that submission's detail page. Clicks on
  // the row's own links and buttons keep their behaviour, and selecting text
  // in a row does not navigate.
  function openSubmissionFromRow(event, submissionId) {
    if (event.target.closest('a, button, input, select, textarea, label')) return;
    if (window.getSelection?.()?.toString()) return;
    navigate(`/submissions/${submissionId}`);
  }
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // GET /me/capabilities, shared with BackendWorkspace's nav via the same query cache.
  const capabilitiesQuery = useSubmitterCapabilities(token);
  const capabilities = capabilitiesQuery.isSuccess && isSubmitterCapabilities(capabilitiesQuery.data)
    ? capabilitiesQuery.data
    : null;

  useEffect(() => {
    if (capabilitiesQuery.error instanceof ApiError && capabilitiesQuery.error.status === 401) onUnauthorized();
  }, [capabilitiesQuery.error, onUnauthorized]);

  useEffect(() => {
    if (capabilitiesQuery.isSuccess && !isSubmitterCapabilities(capabilitiesQuery.data)) {
      setError('The account capabilities response is invalid. Refresh the page or contact support.');
    }
  }, [capabilitiesQuery.isSuccess, capabilitiesQuery.data]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    backendApi.submitterSubmissions(token, { page, size: 25 }, controller.signal)
      .then(setResult)
      .catch((reason) => {
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setError(reason instanceof Error ? reason.message : 'Could not load your submissions.');
        }
      }).finally(() => setLoading(false));
    return () => controller.abort();
  }, [token, page, onUnauthorized]);

  async function deleteDraft() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    setNotice('');
    try {
      await backendApi.deleteSubmissionDraft(token, deleteTarget.id);
      setNotice(`Draft "${deleteTarget.title}" was deleted.`);
      setResult((current) => {
        if (!current) return current;
        const totalElements = Math.max(0, current.totalElements - 1);
        return {
          ...current,
          items: current.items.filter((item) => item.id !== deleteTarget.id),
          totalElements,
          totalPages: Math.ceil(totalElements / Math.max(1, current.size)),
        };
      });
      setDeleteTarget(null);
      if (result?.items.length === 1 && page > 0) setPage((value) => Math.max(0, value - 1));
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      setDeleteError(reason instanceof Error ? reason.message : 'Could not delete this draft. Try again.');
    } finally {
      setDeleting(false);
    }
  }

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase();
  const activeFilter = FILTERS.find((entry) => entry.key === filter) ?? FILTERS[0];
  const filterCounts = Object.fromEntries(FILTERS.map((entry) => [entry.key, (result?.items ?? []).filter(entry.match).length]));
  const visibleSubmissions = (result?.items ?? []).filter((item) => {
    if (!activeFilter.match(item)) return false;
    if (!normalizedSearch) return true;
    return [item.title, item.code, item.id, item.category, item.stage]
      .some((value) => String(value ?? '').toLocaleLowerCase().includes(normalizedSearch));
  });

  return (
    <div className="live-page page-enter my-submissions-page">
      <section className="my-submissions-hero" aria-labelledby="my-submissions-title">
        <div className="my-submissions-hero-copy">
          <p className="eyebrow">MY WORKSPACE · SUBMITTER HOME</p>
          <div className="my-submissions-title-row">
            <h1 id="my-submissions-title">My submissions</h1>
            {capabilities && (
              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="my-submissions-access-trigger" aria-label="Account access details">
                      <CircleHelp size={15} aria-hidden="true" />
                      <span>Account access</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="my-submissions-access-tooltip" side="bottom" align="start" sideOffset={8}>
                    <div>
                      <p className="eyebrow">ACCOUNT ACCESS</p>
                      <p>{capabilities.message}</p>
                      {capabilities.modules.some((module) => module.availability === 'NOT_CONFIGURED') && (
                        <div className="locked-modules">
                          {capabilities.modules
                            .filter((module) => module.availability === 'NOT_CONFIGURED')
                            .map((module) => <span key={module.key}><LockKeyhole size={13} />{module.label}</span>)}
                        </div>
                      )}
                    </div>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
          <p className="my-submissions-hero-description">
            Keep your briefs close, catch important updates, and see what needs your attention.
          </p>
          <div className="my-submissions-hero-actions">
            <Link className="btn btn-primary my-submissions-hero-action" to="/submissions/new">
              <Plus size={16} aria-hidden="true" />
              Submit a brief
            </Link>
            <span className="my-submissions-hero-note">
              <ShieldCheck size={15} aria-hidden="true" />
              Your case records are read-only
            </span>
          </div>
        </div>
        <div className="my-submissions-hero-visual">
          <img src="/login-hero.jpg" alt="" />
          <div className="my-submissions-hero-image-shade" aria-hidden="true" />
          <div className="my-submissions-hero-orbit" aria-hidden="true" />
          <aside className="my-submissions-hero-stat" aria-label="Submission overview">
            <span className="my-submissions-hero-stat-label">
              <Sparkles size={13} aria-hidden="true" />
              YOUR WORKSPACE
            </span>
            <strong>{result ? result.totalElements : '—'}</strong>
            <span>{result?.totalElements === 1 ? 'brief in your workspace' : 'briefs in your workspace'}</span>
          </aside>
          <div className="my-submissions-hero-caption">
            <span>MAKERERE UNIVERSITY · UNIPOD</span>
            <p>Big ideas start<br />with a first brief.</p>
          </div>
        </div>
      </section>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      {notice && <div className="my-submissions-notice" role="status"><CircleCheck size={17} />{notice}</div>}
      <section className="my-submissions-panel">
          <div className="my-submissions-toolbar">
            <div className="my-submissions-table-heading">
              <span className="my-submissions-heading-icon"><FileText size={17} /></span>
              <div>
                <h2>Brief submissions</h2>
                <p>Review the status and latest activity on your briefs.</p>
              </div>
            </div>
            <label className="my-submissions-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search submissions"
                placeholder="Search title, reference or stage"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(0);
                }}
              />
              {searchTerm && (
                <button type="button" aria-label="Clear submission search" onClick={() => setSearchTerm('')}>
                  <X size={15} />
                </button>
              )}
            </label>
          </div>
          {result && result.items.length > 0 && (
            <div className="my-submissions-chips" role="group" aria-label="Filter submissions">
              {FILTERS.filter((entry) => entry.key === 'all' || filterCounts[entry.key] > 0 || filter === entry.key).map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  className={`my-submissions-chip${filter === entry.key ? ' is-active' : ''}`}
                  data-filter={entry.key}
                  aria-pressed={filter === entry.key}
                  onClick={() => setFilter(entry.key)}
                >
                  {entry.label}<b>{filterCounts[entry.key]}</b>
                </button>
              ))}
            </div>
          )}
          <div className="my-submissions-table-wrap">
            <table className="my-submissions-table" aria-label="Brief submissions">
              <thead>
                <tr><th>Submission</th><th>Category</th><th>Current stage</th><th>Received</th><th>Last updated</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6}><LoadingSkeleton label="Loading your submissions…" variant="table" className="my-submissions-table-state" /></td></tr>
                ) : visibleSubmissions.length ? visibleSubmissions.map((item) => {
                  // Both real stages put the ball back in the submitter's court: reception asking
                  // for a missing document (AWAITING_INFORMATION) and a reviewer asking for an
                  // improved version (IMPROVEMENT_REQUESTED) — see SubmissionDetailPage's open
                  // request banner, which now distinguishes the two instead of hedging between them.
                  const waitingOnYou = ['AWAITING_INFORMATION', 'IMPROVEMENT_REQUESTED'].includes(item.stage);
                  const isDraft = item.stage === 'DRAFT';
                  const stageClass = item.stage.toLowerCase().replaceAll('_', '-');
                  const category = CATEGORY_META[item.category] ?? CATEGORY_META.general;
                  const CategoryIcon = category.icon;
                  return (
                    <tr
                      key={item.id}
                      className="my-submissions-row-link"
                      data-tone={stageTone(item.stage)}
                      onClick={(event) => openSubmissionFromRow(event, item.id)}
                    >
                      <td data-label="Submission">
                        <div className="my-submissions-cell">
                          <span className={`my-submissions-tile is-${item.category}`} aria-hidden="true"><CategoryIcon size={18} /></span>
                          <div className="my-submissions-cell__copy">
                            <Link className="case-title" to={isDraft ? `/submissions/${item.id}/edit` : `/submissions/${item.id}`}>
                              <b>{item.title}</b>
                              <small>{item.code || 'Draft · no reference yet'}</small>
                            </Link>
                            {isDraft && <Link to={`/submissions/${item.id}/edit`} className="decision-badge decision-pending my-submissions-response">Continue draft</Link>}
                            {waitingOnYou && <Link to={`/submissions/${item.id}/respond`} className="decision-badge decision-changes_needed my-submissions-response">Waiting on you — respond</Link>}
                          </div>
                        </div>
                      </td>
                      <td data-label="Category"><span className="my-submissions-category">{category.label}</span></td>
                      <td data-label="Current stage"><span className={`my-submissions-stage my-submissions-stage--${stageClass}`}>{formatStage(item.stage)}</span></td>
                      <td data-label="Received">{item.receivedAt ? formatDate(item.receivedAt) : <span className="my-submissions-muted">Not received</span>}</td>
                      <td data-label="Last updated">
                        <span className="my-submissions-updated" title={formatDate(item.updatedAt)}>
                          <b>{relativeDay(item.updatedAt)}</b>
                          <small>{formatDate(item.updatedAt)}</small>
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="my-submissions-actions">
                          <Link
                            className="my-submissions-row-action"
                            to={`/submissions/${item.id}`}
                            aria-label={`View brief: ${item.title}`}
                            title="View brief"
                          >
                            <Eye size={15} aria-hidden="true" />
                          </Link>
                          {isDraft && (
                            <button
                              className="my-submissions-row-action is-destructive"
                              type="button"
                              aria-label={`Delete draft: ${item.title}`}
                              title="Delete draft"
                              onClick={() => {
                                setDeleteError('');
                                setDeleteTarget(item);
                              }}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan={6}>
                      <div className="my-submissions-table-state my-submissions-empty-state">
                        <span className="my-submissions-empty-icon"><Inbox size={22} /></span>
                        <h3>{normalizedSearch ? 'No matching submissions' : 'No submissions yet'}</h3>
                        <p>{normalizedSearch
                          ? 'Try another title, reference or stage, or clear your search.'
                          : 'Your submitted briefs will appear here with their latest status and activity.'}</p>
                        {normalizedSearch
                          ? <button className="my-submissions-clear-search" type="button" onClick={() => setSearchTerm('')}>Clear search</button>
                          : <Link className="my-submissions-empty-action" to="/submissions/new">Register a submission <span aria-hidden="true">→</span></Link>}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {result && (
            <div className="my-submissions-pagination">
              <span>{normalizedSearch
                ? `${visibleSubmissions.length} matches on this page`
                : `${result.totalElements} ${result.totalElements === 1 ? 'submission' : 'submissions'}`}</span>
              {result.totalPages > 1 && (
                <div>
                  <button type="button" disabled={page <= 0 || loading} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button>
                  <span>Page {page + 1} of {result.totalPages}</span>
                  <button type="button" disabled={page + 1 >= result.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
                </div>
              )}
            </div>
          )}
      </section>
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteError('');
          }
        }}
      >
        <AlertDialogContent className="my-submissions-delete-dialog">
          <AlertDialogHeader className="my-submissions-delete-dialog-header">
            <span className="my-submissions-delete-dialog-icon"><Trash2 size={19} aria-hidden="true" /></span>
            <AlertDialogTitle className="my-submissions-delete-dialog-title">Delete this draft?</AlertDialogTitle>
            <AlertDialogDescription className="my-submissions-delete-dialog-description">
              {deleteTarget
                ? <><strong>{deleteTarget.title}</strong> and its uploaded files will be permanently deleted. Submitted briefs cannot be deleted.</>
                : 'This draft and its uploaded files will be permanently deleted. Submitted briefs cannot be deleted.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p className="my-submissions-delete-dialog-error" role="alert">{deleteError}</p>}
          <AlertDialogFooter className="my-submissions-delete-dialog-footer">
            <AlertDialogCancel className="my-submissions-delete-dialog-cancel" disabled={deleting}>
              Keep draft
            </AlertDialogCancel>
            <button
              type="button"
              className="my-submissions-delete-dialog-confirm"
              disabled={deleting || !deleteTarget}
              onClick={() => void deleteDraft()}
            >
              {deleting ? <LoaderCircle size={15} className="spin" /> : <Trash2 size={15} aria-hidden="true" />}
              {deleting ? 'Deleting…' : 'Delete draft'}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
