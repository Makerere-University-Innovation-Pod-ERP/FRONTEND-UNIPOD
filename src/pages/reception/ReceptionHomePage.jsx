import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CircleHelp,
  ClipboardList,
  FileWarning,
  History,
  Inbox,
  RefreshCw,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useReceptionHome } from '@/hooks/useReception';
import { BriefTable, Counter, ErrorBanner, Loading, ReceptionHero } from './shared';
import { useSignOutOn401 } from './helpers';
import '../../components/PageGuide.css';

const RECEPTION_GUIDE_KEY = 'reception-home-guide-dismissed';
const RECEPTION_GUIDE_STEPS = [
  {
    target: '#reception-walk-in',
    title: 'Register a walk-in',
    description: 'Start a new walk-in submission when someone brings a brief to the front desk in person.',
  },
  {
    target: '#reception-missing-documents',
    title: 'Follow up on missing documents',
    description: 'Open the list of briefs that are still waiting on information from the submitter.',
  },
  {
    target: '#reception-search',
    title: 'Find a brief',
    description: 'Search the queue by reference, title, or submitter name to jump straight to a case.',
  },
  {
    target: '#reception-queue',
    title: 'Open a new brief',
    description: 'Select any brief to check its details, verify attached documents, and forward it for review.',
  },
];

/** Reception home: work-queue counters and a searchable list of new briefs. */
export function ReceptionHomePage({ token, onUnauthorized }) {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const { data, isLoading, isFetching, error, refetch } = useReceptionHome(token, deferredSearch);
  useSignOutOn401(error, onUnauthorized);

  const [guideOpen, setGuideOpen] = useState(
    () => window.localStorage.getItem(RECEPTION_GUIDE_KEY) !== 'true',
  );
  const [guideDismissed, setGuideDismissed] = useState(
    () => window.localStorage.getItem(RECEPTION_GUIDE_KEY) === 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const guideTriggerRef = useRef(null);

  useLayoutEffect(() => {
    if (!guideOpen || isLoading) return undefined;

    const target = document.querySelector(RECEPTION_GUIDE_STEPS[guideStep].target);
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
  }, [guideOpen, guideStep, isLoading]);

  useEffect(() => {
    if (guideOpen && spotlightRect) {
      document.querySelector('.page-guide__next')?.focus();
    }
  }, [guideOpen, guideStep, spotlightRect]);

  function closeGuide() {
    window.localStorage.setItem(RECEPTION_GUIDE_KEY, 'true');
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
    if (nextStep >= RECEPTION_GUIDE_STEPS.length) {
      closeGuide();
      return;
    }
    setGuideStep(nextStep);
  }

  return (
    <div className="live-page page-enter">
      <ReceptionHero
        id="reception-home-title"
        eyebrow="RECEPTION · HOME"
        title={<>Reception <em>home</em></>}
        description="New briefs waiting to be checked and forwarded."
        metaPrimary={data ? `${data.counters.waiting} awaiting check` : 'Intake desk'}
        metaSecondary="Verify details, documents, and route briefs"
        icon={ClipboardList}
        statValue={data?.counters.waiting ?? '—'}
        statLabel="briefs waiting"
        actions={(
          <>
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
                  side="bottom"
                  align="start"
                  sideOffset={8}
                  collisionPadding={12}
                >
                  Open a guided walkthrough of walk-ins, missing documents, search, and the brief queue.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Link id="reception-walk-in" className="btn btn-primary" to="/reception/walk-in"><UserPlus size={15} />Walk-in submission</Link>
            <Link id="reception-missing-documents" className="btn btn-outline" to="/reception/missing-documents"><FileWarning size={15} />Missing documents</Link>
            <button type="button" className="btn btn-outline" disabled={isFetching} onClick={() => void refetch()}>
              <RefreshCw size={15} className={isFetching ? 'spin' : ''} />Refresh
            </button>
          </>
        )}
      />

      {data && (
        <section className="reception-stats" aria-label="Reception work queue">
          <Counter label="Waiting" value={data.counters.waiting} hint="New briefs to check and forward" icon={Inbox} />
          <Counter label="Missing documents" value={data.counters.missingDocuments} hint="Waiting on the submitter" icon={FileWarning} tone="amber" />
          <Counter label="Updated recently" value={data.counters.updatedRecently} hint="Recent activity on briefs" icon={History} tone="slate" />
        </section>
      )}

      <ErrorBanner error={error} fallback="Could not load the reception home." onRetry={() => void refetch()} />

      <section id="reception-queue" className="live-panel">
        <label id="reception-search" className="live-search">
          <Search size={16} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by reference, title or submitter…"
            aria-label="Search new briefs"
          />
        </label>
        {isLoading ? (
          <Loading label="Loading new briefs…" variant="table" />
        ) : data?.items.length ? (
          <BriefTable items={data.items} />
        ) : data ? (
          <p className="live-empty">{search ? 'No briefs match your search.' : 'No new briefs are waiting.'}</p>
        ) : null}
      </section>

      {guideOpen && spotlightRect && createPortal(
        <div className="page-guide" aria-label="Reception home guide">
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
            aria-labelledby="reception-tour-title"
            aria-describedby="reception-tour-description"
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
              <span>RECEPTION GUIDE · {guideStep + 1} OF {RECEPTION_GUIDE_STEPS.length}</span>
              <button type="button" onClick={closeGuide} aria-label="Close reception guide">
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <h2 id="reception-tour-title">{RECEPTION_GUIDE_STEPS[guideStep].title}</h2>
            <p id="reception-tour-description">{RECEPTION_GUIDE_STEPS[guideStep].description}</p>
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
                <button
                  type="button"
                  className="page-guide__next"
                  onClick={() => moveGuide(1)}
                >
                  {guideStep === RECEPTION_GUIDE_STEPS.length - 1 ? 'Finish' : 'Next'}
                  {guideStep < RECEPTION_GUIDE_STEPS.length - 1 && <ArrowRight size={14} aria-hidden="true" />}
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
