import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, CircleAlert, CircleHelp, FileText, GraduationCap, Search, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, backendApi } from '@/services/backend-api';
import { canCreateSubmission } from '@/lib/auth';
import { STAGES } from '@/lib/case-status';
import { SubmissionRows } from '@/components/SubmissionRows';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import '../components/PageGuide.css';
import './notifications.css';

const GENERAL_SUBMISSIONS_GUIDE = {
  key: 'general-submissions-guide-dismissed',
  label: 'GENERAL INNOVATIONS',
  ariaLabel: 'General innovations guide',
  titleId: 'general-submissions-guide-title',
  descriptionId: 'general-submissions-guide-description',
  tooltip: 'Open a guided walkthrough of search, filters, and case details.',
  steps: [
    {
      target: '#general-submissions-title',
      title: 'Review general innovations',
      description: 'This page lists general innovation cases visible to your account. The summary shows how many submissions are available.',
    },
    {
      target: '#general-submissions-search',
      title: 'Search by title',
      description: 'Enter words from a case title, then select Search to apply your query.',
    },
    {
      target: '#general-submissions-filters',
      title: 'Narrow the results',
      description: 'Filter submissions by workflow stage or responsible sector. Changing either filter refreshes the results automatically.',
    },
    {
      target: '#general-submissions-results',
      title: 'Open and browse cases',
      description: 'Compare each case’s stage, sector, and received date. Select a case title or its open button for details, and use pagination to browse more results.',
    },
  ],
};
const STUDENT_SUBMISSIONS_GUIDE = {
  key: 'student-submissions-guide-dismissed',
  label: 'STUDENT PROJECTS',
  ariaLabel: 'Student projects guide',
  titleId: 'student-submissions-guide-title',
  descriptionId: 'student-submissions-guide-description',
  tooltip: 'Open a guided walkthrough of searching and reviewing student projects.',
  steps: [
    {
      target: '#student-submissions-title',
      title: 'Review student projects',
      description: 'This page lists student innovation submissions visible to your account. The summary shows how many are available.',
    },
    {
      target: '#student-submissions-search',
      title: 'Search by title',
      description: 'Enter words from a project title, then select Search to apply your query.',
    },
    {
      target: '#student-submissions-filters',
      title: 'Narrow the results',
      description: 'Filter student submissions by workflow stage or responsible sector. Changing either filter refreshes the results automatically.',
    },
    {
      target: '#student-submissions-results',
      title: 'Open and browse projects',
      description: 'Compare each project’s stage, sector, and received date. Select a project title or its open button for details, and use pagination to browse more results.',
    },
  ],
};
const ALL_SUBMISSIONS_GUIDE = {
  key: 'all-submissions-guide-dismissed',
  label: 'ALL SUBMISSIONS',
  ariaLabel: 'All submissions guide',
  titleId: 'all-submissions-guide-title',
  descriptionId: 'all-submissions-guide-description',
  tooltip: 'Open a walkthrough of searching, filtering, and reviewing submissions.',
  steps: [
    {
      target: '#all-submissions-search',
      title: 'Search by title',
      description: 'Enter words from a case title, then select Search to apply your query.',
    },
    {
      target: '#all-submissions-filters',
      title: 'Filter submissions',
      description: 'Choose a category, workflow stage, or sector to narrow the results. Changing a filter refreshes the list automatically.',
    },
    {
      target: '#all-submissions-results',
      title: 'Review and open cases',
      description: 'Compare each case’s type, stage, sector, and received date. Open a case from its title or arrow button, and use pagination to browse more.',
    },
  ],
};

export function LiveSubmissions({
  token,
  roles,
  onUnauthorized,
  fixedCategory,
}) {
  const isGeneralPage = fixedCategory === 'general';
  const isStudentPage = fixedCategory === 'student';
  const isAllSubmissionsPage = fixedCategory == null;
  const hasSubmissionHero = isGeneralPage || isStudentPage;
  const guide = isGeneralPage
    ? GENERAL_SUBMISSIONS_GUIDE
    : isStudentPage ? STUDENT_SUBMISSIONS_GUIDE
      : isAllSubmissionsPage ? ALL_SUBMISSIONS_GUIDE : null;
  const [result, setResult] = useState(null);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [stage, setStage] = useState('');
  const [sector, setSector] = useState('');
  const [sectors, setSectors] = useState([]);
  const [sectorError, setSectorError] = useState('');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [guideOpen, setGuideOpen] = useState(
    () => guide !== null && window.localStorage.getItem(guide.key) !== 'true',
  );
  const [guideDismissed, setGuideDismissed] = useState(
    () => guide === null || window.localStorage.getItem(guide.key) === 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const guideTriggerRef = useRef(null);
  const guideKeyRef = useRef(guide?.key ?? null);
  const guideStepIndex = guide ? Math.min(guideStep, guide.steps.length - 1) : 0;
  const selectedCategory = fixedCategory ?? category;

  useEffect(() => {
    const nextGuideKey = guide?.key ?? null;
    if (guideKeyRef.current === nextGuideKey) return;

    guideKeyRef.current = nextGuideKey;
    const dismissed = !guide || window.localStorage.getItem(guide.key) === 'true';
    setGuideDismissed(dismissed);
    setGuideOpen(Boolean(guide && !dismissed));
    setGuideStep(0);
    setSpotlightRect(null);
  }, [guide]);

  useLayoutEffect(() => {
    if (!guide || !guideOpen || loading) return undefined;

    const target = document.querySelector(guide.steps[guideStepIndex].target);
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
  }, [guide, guideOpen, guideStepIndex, loading]);

  useEffect(() => {
    if (guide && guideOpen && spotlightRect) {
      document.querySelector('.page-guide__next')?.focus();
    }
  }, [guide, guideOpen, guideStepIndex, spotlightRect]);

  function closeGuide() {
    if (!guide) return;
    window.localStorage.setItem(guide.key, 'true');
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
    if (!guide || nextStep >= guide.steps.length) {
      closeGuide();
      return;
    }
    setGuideStep(nextStep);
  }

  useEffect(() => {
    const controller = new AbortController();
    backendApi.sectorFilterOptions(token, controller.signal)
      .then(setSectors)
      .catch((reason) => {
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setSectorError(reason instanceof Error ? reason.message : 'Could not load sector filters.');
        }
      });
    return () => controller.abort();
  }, [token, onUnauthorized]);

  useEffect(() => {
    const controller = new AbortController();
    backendApi.submissions(token, { page, size: 25, q: search, category: selectedCategory, stage, sector }, controller.signal)
      .then(setResult)
      .catch((reason) => {
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setError(reason instanceof Error ? reason.message : 'Could not load submissions.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [token, page, search, selectedCategory, stage, sector, onUnauthorized]);

  function submitSearch(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    setPage(0);
    setSearch(query.trim());
  }

  return (
    <div className="live-page page-enter">
      {hasSubmissionHero ? (
        <section className="inbox-hero" aria-labelledby={isGeneralPage ? 'general-submissions-title' : 'student-submissions-title'}>
          <div className="inbox-hero-copy">
            <p className="inbox-eyebrow">
              <Sparkles size={13} /> {isGeneralPage ? 'GENERAL INNOVATION' : 'STUDENT PROJECTS'} · SUBMISSIONS
            </p>
            <h1 id={isGeneralPage ? 'general-submissions-title' : 'student-submissions-title'}>
              {isGeneralPage ? <>General <em>innovations</em></> : <>Student <em>projects</em></>}
            </h1>
            <p className="inbox-hero-description">
              {isGeneralPage
                ? 'Search and review cases visible to your account.'
                : 'Track and review student innovation submissions, all in one place.'}
            </p>
            <div className="inbox-hero-meta">
              <span><i /> {result ? `${result.totalElements} submissions` : 'Submissions'}</span>
              <span>{isGeneralPage ? 'Review the latest case activity' : 'Follow student project activity'}</span>
            </div>
            <div className="inbox-hero-actions">
              {guide && (
                <TooltipProvider delayDuration={0}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        ref={guideTriggerRef}
                        type="button"
                        aria-label="How to use this page"
                        className={`btn btn-outline inbox-hero-guide-trigger${guideDismissed ? ' is-compact' : ''}`}
                        onClick={openGuide}
                      >
                        <CircleHelp size={15} aria-hidden="true" />
                        <span className="guide-trigger-label">How to use this page</span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent
                      className="page-guide-trigger-tooltip"
                      side={isStudentPage ? 'bottom' : 'right'}
                      align="start"
                      sideOffset={isStudentPage ? 8 : 10}
                      collisionPadding={12}
                    >
                      {guide.tooltip}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {isStudentPage && canCreateSubmission(roles) && (
                <Link className="btn btn-primary" to="/submissions/new">New submission</Link>
              )}
            </div>
          </div>
          <div className="inbox-hero-art" aria-hidden="true">
            <div className="inbox-orbit inbox-orbit-one" />
            <div className="inbox-orbit inbox-orbit-two" />
            <div className="inbox-hero-bell">
              {isStudentPage
                ? <GraduationCap size={30} strokeWidth={1.5} />
                : <FileText size={30} strokeWidth={1.5} />}
            </div>
            <div className="inbox-float-card">
              <span className="inbox-float-icon"><Sparkles size={14} /></span>
              <span><b>{result?.totalElements ?? '—'}</b><small>on your radar</small></span>
            </div>
            <span className="inbox-spark inbox-spark-one">✦</span>
            <span className="inbox-spark inbox-spark-two">✧</span>
          </div>
        </section>
      ) : (
        <div className="live-page-heading">
          <div>
            <h1 id={isAllSubmissionsPage ? 'all-submissions-title' : undefined}>
              {fixedCategory === 'student' ? 'Student projects' : 'Submissions'}
            </h1>
            <p>Search and review cases visible to your account.</p>
          </div>
          <div className="heading-actions submissions-heading-actions">
            {isAllSubmissionsPage && (
              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      ref={guideTriggerRef}
                      type="button"
                      aria-label="How to use this page"
                      className={`btn btn-outline submissions-guide-trigger${guideDismissed ? ' is-compact' : ''}`}
                      onClick={openGuide}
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
                    {ALL_SUBMISSIONS_GUIDE.tooltip}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {canCreateSubmission(roles) && <Link className="btn btn-primary" to="/submissions/new">New submission</Link>}
          </div>
        </div>
      )}
      <section className="live-panel">
        <form
          id={isGeneralPage
            ? 'general-submissions-filters'
            : isStudentPage ? 'student-submissions-filters'
              : isAllSubmissionsPage ? 'all-submissions-filters' : undefined}
          className="submission-filters"
          onSubmit={submitSearch}
        >
          <label
            id={isGeneralPage
              ? 'general-submissions-search'
              : isStudentPage ? 'student-submissions-search'
                : isAllSubmissionsPage ? 'all-submissions-search' : undefined}
            className="live-search"
          >
            <Search size={16} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title…" aria-label="Search submissions" />
          </label>
          {!fixedCategory && (
            <Select value={category || '__all__'} onValueChange={(value) => { setError(''); setLoading(true); setPage(0); setCategory(value === '__all__' ? '' : value); }}>
              <SelectTrigger aria-label="Filter by category" className="submission-filter-select-trigger">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent className="submission-select-content submission-filter-select-content" sideOffset={6}>
                <SelectItem value="__all__">All categories</SelectItem>
                <SelectItem value="student">Student projects</SelectItem>
                <SelectItem value="general">General innovations</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Select value={stage || '__all__'} onValueChange={(value) => { setError(''); setLoading(true); setPage(0); setStage(value === '__all__' ? '' : value); }}>
            <SelectTrigger aria-label="Filter by stage" className="submission-filter-select-trigger">
              <SelectValue placeholder="All stages" />
            </SelectTrigger>
            <SelectContent className="submission-select-content submission-filter-select-content" sideOffset={6}>
              <SelectItem value="__all__">All stages</SelectItem>
              {STAGES.map((value) => <SelectItem value={value} key={value}>{value.replaceAll('_', ' ')}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sector || '__all__'} onValueChange={(value) => { setError(''); setLoading(true); setPage(0); setSector(value === '__all__' ? '' : value); }}>
            <SelectTrigger aria-label="Filter by sector" className="submission-filter-select-trigger">
              <SelectValue placeholder="All sectors" />
            </SelectTrigger>
            <SelectContent className="submission-select-content submission-filter-select-content" sideOffset={6}>
              <SelectItem value="__all__">All sectors</SelectItem>
              {sectors.map((item) => <SelectItem value={item.id} key={item.id}>{item.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <button
            className={`btn ${isStudentPage ? 'btn-primary student-submissions-search-submit' : 'btn-outline'}`}
            type="submit"
          >
            Search
          </button>
        </form>
        {sectorError && <div className="api-error api-error-banner" role="alert">{sectorError}</div>}
        {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
        <div
          id={isGeneralPage
            ? 'general-submissions-results'
            : isStudentPage ? 'student-submissions-results'
              : isAllSubmissionsPage ? 'all-submissions-results' : undefined}
        >
          {loading && !result
            ? <LoadingSkeleton label="Loading submissions…" variant="table" />
            : result ? <SubmissionRows rows={result.items} /> : null}
          {result && <div className="pagination">
            <span>{result.totalElements} {result.totalElements === 1 ? 'submission' : 'submissions'}</span>
            <div><button className="btn btn-outline" disabled={page <= 0 || loading} onClick={() => { setError(''); setLoading(true); setPage((value) => Math.max(0, value - 1)); }}>Previous</button><span>Page {result.totalPages ? page + 1 : 0} of {result.totalPages}</span><button className="btn btn-outline" disabled={page + 1 >= result.totalPages || loading} onClick={() => { setError(''); setLoading(true); setPage((value) => value + 1); }}>Next</button></div>
          </div>}
        </div>
      </section>
      {guide && guideOpen && spotlightRect && createPortal(
        <div className="page-guide" aria-label={guide.ariaLabel}>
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
            aria-labelledby={guide.titleId}
            aria-describedby={guide.descriptionId}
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
              <span>{guide.label} GUIDE · {guideStepIndex + 1} OF {guide.steps.length}</span>
              <button type="button" onClick={closeGuide} aria-label={`Close ${guide.ariaLabel}`}>
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <h2 id={guide.titleId}>{guide.steps[guideStepIndex].title}</h2>
            <p id={guide.descriptionId}>{guide.steps[guideStepIndex].description}</p>
            <footer>
              <button type="button" className="page-guide__skip" onClick={closeGuide}>
                Skip guide
              </button>
              <div>
                <button
                  type="button"
                  className="page-guide__back"
                  onClick={() => moveGuide(-1)}
                  disabled={guideStepIndex === 0}
                >
                  <ArrowLeft size={14} aria-hidden="true" />Back
                </button>
                <button type="button" className="page-guide__next" onClick={() => moveGuide(1)}>
                  {guideStepIndex === guide.steps.length - 1 ? 'Finish' : 'Next'}
                  {guideStepIndex < guide.steps.length - 1 && <ArrowRight size={14} aria-hidden="true" />}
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
