import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CircleAlert, CircleHelp, ClipboardList } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PageGuide, usePageGuide } from '@/components/PageGuide';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import { useFactFindingQueue } from '@/hooks/useFactFinding';
import { ApiError } from '@/services/api-client';
import { formatStage } from '@/lib/presentation';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';

const FACT_FINDING_OVERVIEW_GUIDE_KEY = 'fact-finding-overview-guide-dismissed';
const FACT_FINDING_OVERVIEW_GUIDE_STEPS = [
  {
    target: '#fact-finding-overview-summary',
    title: 'Read the queue summary',
    description: 'See how many cases are waiting, including those newly forwarded to your unit.',
  },
  {
    target: '#fact-finding-overview-priority',
    title: 'Pick up a priority case',
    description: 'Open a case from the attention list to review its completeness and relevance.',
  },
  {
    target: '#fact-finding-overview-workspace',
    title: 'Open the workspace',
    description: 'Use the workspace to assess documents, run the four checks, and record the next action.',
  },
];

export function FactFindingOverview({ token, onUnauthorized }) {
  const { data: queue, isLoading, error } = useFactFindingQueue(token);
  const guide = usePageGuide({
    storageKey: FACT_FINDING_OVERVIEW_GUIDE_KEY,
    steps: FACT_FINDING_OVERVIEW_GUIDE_STEPS,
    ready: !isLoading && Boolean(queue),
  });

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) onUnauthorized();
  }, [error, onUnauthorized]);

  const forwarded = queue?.filter((item) => item.stage === 'FORWARDED').length ?? 0;
  const inFactFinding = queue?.filter((item) => item.stage === 'IN_FACT_FINDING').length ?? 0;

  return (
    <div className="live-page page-enter">
      <PageHeroBanner
        id="fact-finding-overview-title"
        className="fact-finding-hero"
        eyebrow="FACT-FINDING OFFICER · OVERVIEW"
        title={<>Fact-finding <em>queue.</em></>}
        description="Completeness and relevance assessments waiting on your review."
        metaPrimary={isLoading ? 'Loading queue' : `${queue?.length ?? 0} cases awaiting assessment`}
        metaSecondary={`${forwarded} newly forwarded · ${inFactFinding} in progress`}
        icon={ClipboardList}
        statValue={isLoading ? '—' : (queue?.length ?? 0)}
        statLabel="cases waiting"
        actions={(
          <>
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    ref={guide.triggerRef}
                    type="button"
                    aria-label="How to use this page"
                    className={`btn btn-outline inbox-hero-guide-trigger${guide.dismissed ? ' is-compact' : ''}`}
                    onClick={guide.openGuide}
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
                  Open a guided walkthrough of the fact-finding queue and workspace.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Link id="fact-finding-overview-workspace" className="btn btn-primary" to="/fact-finding/queue"><ClipboardList size={16} />Open fact-finding<ArrowRight size={15} /></Link>
          </>
        )}
      />
      {error && !(error instanceof ApiError && error.status === 401) && (
        <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error instanceof Error ? error.message : 'Could not load the fact-finding queue.'}</div>
      )}
      {isLoading ? (
        <LoadingSkeleton label="Loading fact-finding queue…" variant="metrics-list" />
      ) : (
        <>
          <section id="fact-finding-overview-summary" className="live-metrics" aria-label="Fact-finding summary">
            <Metric label="In queue" value={queue?.length ?? 0} note="Cases awaiting assessment" />
            <Metric label="Newly forwarded" value={forwarded} note="Fact-finding not yet started" />
            <Metric label="In fact-finding" value={inFactFinding} note="Assessment in progress" />
          </section>
          <section id="fact-finding-overview-priority" className="live-panel live-recent">
            <div className="live-panel-heading"><div><p className="eyebrow">PRIORITY QUEUE</p><h2>Needs attention</h2></div><Link to="/fact-finding/queue">Open workspace <ArrowUpRight size={14} /></Link></div>
            {queue?.length ? (
              <div className="attention-list">{queue.map((item) => (
                <Link className="attention-row" to={`/fact-finding/cases/${item.id}`} key={item.id}>
                  <span className="attention-icon"><CircleAlert size={16} /></span>
                  <span className="attention-copy"><b>{item.title}</b><small>{item.code || 'Uncoded'} · {formatStage(item.stage)} · {item.reason}</small></span>
                  <ArrowRight size={15} />
                </Link>
              ))}</div>
            ) : <p className="live-empty">Nothing is waiting for fact-finding right now.</p>}
          </section>
        </>
      )}
      <PageGuide guide={guide} steps={FACT_FINDING_OVERVIEW_GUIDE_STEPS} label="Fact-finding" titleId="fact-finding-overview-tour" />
    </div>
  );
}

function Metric({ label, value, note }) {
  return <article className="live-metric"><p>{label}</p><strong>{value}</strong><small>{note}</small></article>;
}
