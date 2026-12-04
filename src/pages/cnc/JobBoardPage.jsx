import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CircleHelp, Plus, X } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useCncJobs } from '@/hooks/useCnc';
import { CNC_STAGES } from '@/services/cnc';
import { ErrorBanner, Loading, PageHeading, PaymentBadge, STAGE_LABELS, formatDate } from './shared';

const BOARD_GUIDE_DISMISSED_KEY = 'cnc-job-board-guide-dismissed';
const BOARD_GUIDE_STEPS = [
  {
    target: '.cnc-job-board-page .tx-column:first-child h2',
    title: 'Follow jobs by stage',
    description: 'Each column groups jobs by their current stage. On smaller screens, swipe sideways to see every stage.',
  },
  {
    target: '.cnc-job-board-page .tx-column:first-child .tx-card',
    fallback: '.cnc-job-board-page .tx-column:first-child',
    title: 'Open a job card',
    description: 'Select a card to view the job and its available next steps. Cards are not moved between stages by dragging.',
  },
  {
    target: '.cnc-job-board-page .cnc-job-board__new-job',
    title: 'Add a job',
    description: 'Choose New job to submit a request. It will appear in the New column for the workshop team to review.',
  },
];

export function JobBoardPage({ token }) {
  const jobsQuery = useCncJobs(token);
  const [guideOpen, setGuideOpen] = useState(
    () => window.localStorage.getItem(BOARD_GUIDE_DISMISSED_KEY) !== 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlight, setSpotlight] = useState(null);
  const jobs = jobsQuery.data ?? [];
  const hasSpotlight = spotlight !== null;

  useEffect(() => {
    if (!guideOpen || jobsQuery.isPending) {
      setSpotlight(null);
      return undefined;
    }

    const step = BOARD_GUIDE_STEPS[guideStep];
    const target = document.querySelector(step.target)
      ?? (step.fallback ? document.querySelector(step.fallback) : null);
    if (!target) {
      setSpotlight(null);
      return undefined;
    }

    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });
    }
    const measure = () => {
      const bounds = target.getBoundingClientRect();
      const left = Math.max(8, bounds.left - 6);
      const top = Math.max(8, bounds.top - 6);
      const right = Math.min(window.innerWidth - 8, bounds.right + 6);
      const bottom = Math.min(window.innerHeight - 8, bounds.bottom + 6);
      const popoverWidth = Math.min(360, window.innerWidth - 32);
      const popoverHeight = 210;
      const popoverTop = bottom + popoverHeight + 16 <= window.innerHeight
        ? bottom + 16
        : Math.max(16, top - popoverHeight - 16);
      const popoverLeft = Math.min(
        Math.max(16, left),
        window.innerWidth - popoverWidth - 16,
      );
      setSpotlight({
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

    measure();
    window.addEventListener('resize', measure);
    document.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      document.removeEventListener('scroll', measure, true);
    };
  }, [guideOpen, guideStep, jobsQuery.isPending]);

  useEffect(() => {
    if (guideOpen && hasSpotlight) {
      document.querySelector('.cnc-board-tour__next')?.focus();
    }
  }, [guideOpen, guideStep, hasSpotlight]);

  function closeGuide() {
    window.localStorage.setItem(BOARD_GUIDE_DISMISSED_KEY, 'true');
    setGuideOpen(false);
    setSpotlight(null);
  }

  function openGuide() {
    setGuideStep(0);
    setGuideOpen(true);
  }

  function moveGuide(direction) {
    const nextStep = guideStep + direction;
    if (nextStep < 0) return;
    if (nextStep >= BOARD_GUIDE_STEPS.length) {
      closeGuide();
      return;
    }
    setGuideStep(nextStep);
  }

  const step = BOARD_GUIDE_STEPS[guideStep];

  return (
    <div className="live-page page-enter cnc-job-board-page">
      <PageHeading title="Job Board" intro="Every CNC & Carpentry job, from new request to collection.">
        <button type="button" className="btn cnc-job-board__guide-button" onClick={openGuide}>
          <CircleHelp size={15} aria-hidden="true" />How to use this board
        </button>
        <Link className="btn btn-primary cnc-job-board__new-job" to="/cnc/jobs/new">
          <Plus size={15} />New job
        </Link>
      </PageHeading>
      <ErrorBanner error={jobsQuery.error} fallback="Could not load the job board." />

      {jobsQuery.isPending ? <Loading label="Loading jobs…" variant="board" columns={CNC_STAGES.length} /> : (
        <TooltipProvider delayDuration={350}>
          <div className="tx-board">
            {CNC_STAGES.map((stage) => {
              const column = jobs.filter((job) => job.stage === stage);
              return (
                <section key={stage} className="tx-column" aria-labelledby={`col-${stage}`} data-testid={`column-${stage}`}>
                  <h2 id={`col-${stage}`}>{STAGE_LABELS[stage]} <span>{column.length}</span></h2>
                  {column.length === 0 && <p className="tx-column-empty">Nothing here.</p>}
                  {column.map((job) => (
                    <Tooltip key={job.id}>
                      <TooltipTrigger asChild>
                        <Link
                          className="tx-card"
                          draggable={false}
                          to={stage === 'NEW' ? `/cnc/review?job=${encodeURIComponent(job.id)}` : `/cnc/jobs/${encodeURIComponent(job.id)}`}
                        >
                          <b>{job.title}</b>
                          <small className="tx-mono">{job.code}</small>
                          <small>{job.specs.customerName ?? job.customerId} · {job.specs.material ?? '—'}</small>
                          {job.dateNeeded && <small>Needed {formatDate(job.dateNeeded)}</small>}
                          {(stage === 'QUOTED' || stage === 'PAYMENT_GATE') && (
                            <span className="tx-card-tags"><PaymentBadge status={job.invoiceStatus} /></span>
                          )}
                        </Link>
                      </TooltipTrigger>
                      <TooltipContent className="cnc-job-board__tooltip">
                        <span>Cards can’t be dragged between stages. Select this card to open the job and view its available next steps.</span>
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </section>
              );
            })}
          </div>
        </TooltipProvider>
      )}
      {guideOpen && spotlight && createPortal(
        <div className="cnc-board-tour" aria-label="Job board guide">
          <div
            className="cnc-board-tour__shade"
            style={{ top: 0, left: 0, width: spotlight.viewportWidth, height: spotlight.top }}
            aria-hidden="true"
          />
          <div
            className="cnc-board-tour__shade"
            style={{
              top: spotlight.top,
              left: 0,
              width: spotlight.left,
              height: spotlight.bottom - spotlight.top,
            }}
            aria-hidden="true"
          />
          <div
            className="cnc-board-tour__shade"
            style={{
              top: spotlight.top,
              left: spotlight.right,
              width: spotlight.viewportWidth - spotlight.right,
              height: spotlight.bottom - spotlight.top,
            }}
            aria-hidden="true"
          />
          <div
            className="cnc-board-tour__shade"
            style={{
              top: spotlight.bottom,
              left: 0,
              width: spotlight.viewportWidth,
              height: spotlight.viewportHeight - spotlight.bottom,
            }}
            aria-hidden="true"
          />
          <div
            className="cnc-board-tour__spotlight"
            style={{
              top: spotlight.top,
              left: spotlight.left,
              width: spotlight.right - spotlight.left,
              height: spotlight.bottom - spotlight.top,
            }}
            aria-hidden="true"
          />
          <section
            className="cnc-board-tour__card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cnc-board-tour-title"
            aria-describedby="cnc-board-tour-description"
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
              top: spotlight.popoverTop,
              left: spotlight.popoverLeft,
              width: spotlight.popoverWidth,
            }}
          >
            <header className="cnc-board-tour__header">
              <span>BOARD GUIDE · {guideStep + 1} OF {BOARD_GUIDE_STEPS.length}</span>
              <button type="button" onClick={closeGuide} aria-label="Close board guide">
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <h2 id="cnc-board-tour-title">{step.title}</h2>
            <p id="cnc-board-tour-description">{step.description}</p>
            <footer>
              <button type="button" className="cnc-board-tour__skip" onClick={closeGuide}>
                Skip guide
              </button>
              <div>
                <button
                  type="button"
                  className="cnc-board-tour__back"
                  onClick={() => moveGuide(-1)}
                  disabled={guideStep === 0}
                >
                  <ArrowLeft size={14} aria-hidden="true" />Back
                </button>
                <button
                  type="button"
                  className="cnc-board-tour__next"
                  onClick={() => moveGuide(1)}
                >
                  {guideStep === BOARD_GUIDE_STEPS.length - 1 ? 'Finish' : 'Next'}
                  {guideStep < BOARD_GUIDE_STEPS.length - 1 && <ArrowRight size={14} aria-hidden="true" />}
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
