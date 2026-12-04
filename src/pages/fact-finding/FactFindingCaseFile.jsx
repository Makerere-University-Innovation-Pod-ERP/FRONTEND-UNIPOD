import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CircleAlert, CircleHelp, FileText } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PageGuide, usePageGuide } from '@/components/PageGuide';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import { useFactFindingCase } from '@/hooks/useFactFinding';
import { ApiError } from '@/services/api-client';
import { formatStage } from '@/lib/presentation';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';

const FACT_FINDING_CASE_GUIDE_KEY = 'fact-finding-case-guide-dismissed';
const FACT_FINDING_CASE_GUIDE_STEPS = [
  {
    target: '#fact-finding-case-summary',
    title: 'Review the submission',
    description: 'Read the project summary to understand the purpose and problem this case addresses.',
  },
  {
    target: '#fact-finding-case-history',
    title: 'Check stage history',
    description: 'See how the case has moved through the workflow and who recorded each change.',
  },
  {
    target: '#fact-finding-case-documents',
    title: 'Inspect documents',
    description: 'Confirm which supporting files are attached and their current status.',
  },
];

export function FactFindingCaseFile({ token, onUnauthorized }) {
  const { id = '' } = useParams();
  const { data: caseFile, isLoading, error } = useFactFindingCase(token, id);
  const guide = usePageGuide({
    storageKey: FACT_FINDING_CASE_GUIDE_KEY,
    steps: FACT_FINDING_CASE_GUIDE_STEPS,
    ready: !isLoading && Boolean(caseFile),
  });

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) onUnauthorized();
  }, [error, onUnauthorized]);

  if (isLoading) return <div className="live-page"><LoadingSkeleton label="Loading case file…" variant="detail" /></div>;
  if (!caseFile) {
    return (
      <div className="live-page">
        <Link to="/fact-finding/queue" className="back-link"><ArrowLeft size={15} />Back to fact-finding</Link>
        {error && !(error instanceof ApiError && error.status === 401) && (
          <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />This case could not be loaded.</div>
        )}
      </div>
    );
  }

  const { submission, documents, stageHistory } = caseFile;

  return (
    <div className="live-page page-enter">
      <PageHeroBanner
        id="fact-finding-case-title"
        className="fact-finding-hero"
        eyebrow={`CASE FILE · ${submission.code || 'UNCODED'}`}
        title={submission.title}
        description={submission.category === 'student' ? 'Student project' : 'General innovation'}
        metaPrimary={`Status: ${formatStage(submission.stage)}`}
        metaSecondary={`${documents.length} documents · ${stageHistory.length} stage updates`}
        icon={FileText}
        statValue={documents.length}
        statLabel="documents"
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
                  align="end"
                  sideOffset={8}
                  collisionPadding={12}
                >
                  Open a guided walkthrough of the case file summary, history, and documents.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Link to="/fact-finding/queue" className="btn btn-outline"><ArrowLeft size={15} />Back to fact-finding</Link>
          </>
        )}
      />
      <div className="detail-grid">
        <section id="fact-finding-case-summary" className="live-panel case-summary">
          <div className="live-panel-heading"><div><p className="eyebrow">SUBMISSION</p><h2>Project summary</h2></div></div>
          <div className="case-fields">
            <Field label="Purpose" value={submission.purpose} />
            <Field label="Problem addressed" value={submission.problemAddressed} />
          </div>
        </section>
        <aside className="detail-side">
          <section id="fact-finding-case-history" className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">CASE HISTORY</p><h2>Stage history</h2></div></div>
            {stageHistory.length ? <ol className="history-list">{stageHistory.map((entry) => <li key={`${entry.changedAt}-${entry.toStage}`}><span className="history-dot" /><b>{formatStage(entry.toStage)}</b><small>{entry.changedBy}</small>{entry.note && <p>{entry.note}</p>}</li>)}</ol> : <p className="live-empty">No stage changes recorded yet.</p>}
          </section>
          <section id="fact-finding-case-documents" className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">SUPPORTING FILES</p><h2>Documents</h2></div></div>
            {documents.length ? <ul className="document-list">{documents.map((document) => <li key={document.id}><span><b>{document.name}</b><small>{formatStage(document.status)}</small></span></li>)}</ul> : <p className="live-empty">No documents have been added to this case.</p>}
          </section>
        </aside>
      </div>
      <PageGuide guide={guide} steps={FACT_FINDING_CASE_GUIDE_STEPS} label="Fact-finding" titleId="fact-finding-case-tour" />
    </div>
  );
}

function Field({ label, value }) {
  return <div className="case-field"><span>{label}</span><p>{value}</p></div>;
}
