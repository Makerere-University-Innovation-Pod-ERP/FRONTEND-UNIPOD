import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, CircleAlert, CircleHelp, ClipboardCheck, LoaderCircle, Undo2, X } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PageGuide, usePageGuide } from '@/components/PageGuide';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import { ApiError, backendApi } from '@/services/backend-api';
import { formatDate, formatStage } from '@/lib/presentation';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';

const DEPARTMENT_RESPONSE_GUIDE_KEY = 'department-response-guide-dismissed';
const DEPARTMENT_RESPONSE_GUIDE_STEPS = [
  {
    target: '#department-response-summary',
    title: 'Review the submission',
    description: 'Read the project summary before deciding whether your department can take it on.',
  },
  {
    target: '#department-response-form',
    title: 'Record your response',
    description: 'Accept the case, or decline and send it back with a reason so the coordinator can reassign it.',
  },
];

export function DepartmentResponsePage({ token, onUnauthorized }) {
  const { id = '' } = useParams();
  const [caseFile, setCaseFile] = useState(null);
  const [allowedStages, setAllowedStages] = useState([]);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [responded, setResponded] = useState(false);
  const guide = usePageGuide({
    storageKey: DEPARTMENT_RESPONSE_GUIDE_KEY,
    steps: DEPARTMENT_RESPONSE_GUIDE_STEPS,
    ready: !loading && Boolean(caseFile) && !responded,
  });

  const load = useCallback(async (signal) => {
    try {
      const [current, transitions] = await Promise.all([
        backendApi.caseFile(token, id, signal),
        backendApi.allowedTransitions(token, id, signal),
      ]);
      setCaseFile(current);
      setAllowedStages(transitions.allowedTransitions);
    } catch (thrown) {
      if (thrown instanceof ApiError && thrown.status === 401) onUnauthorized();
      else if (!(thrown instanceof DOMException && thrown.name === 'AbortError')) {
        setError(thrown instanceof Error ? thrown.message : 'Could not load this case.');
      }
    } finally {
      setLoading(false);
    }
  }, [token, id, onUnauthorized]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function respond(toStage, requireReason) {
    if (requireReason && !reason.trim()) {
      setReasonError('A reason is required before you can decline or send this case back.');
      return;
    }
    setReasonError('');
    setBusy(true);
    setError('');
    try {
      await backendApi.transition(token, id, { to_stage: toStage, note: reason.trim(), version: caseFile.submission.version });
      setResponded(true);
    } catch (thrown) {
      if (thrown instanceof ApiError && thrown.status === 401) onUnauthorized();
      else setError(thrown instanceof Error ? thrown.message : 'The response could not be recorded.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="live-page"><LoadingSkeleton label="Loading case…" variant="detail" /></div>;
  if (!caseFile) {
    return (
      <div className="live-page">
        <Link to="/fact-finding/department" className="back-link"><ArrowLeft size={15} />Back to department queue</Link>
        {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      </div>
    );
  }

  const submission = caseFile.submission;
  const canAccept = allowedStages.includes('IN_REVIEW');
  const canSendBack = allowedStages.includes('IN_FACT_FINDING');

  if (responded) {
    return (
      <div className="live-page page-enter">
        <PageHeroBanner
          id="department-response-sent-title"
          className="fact-finding-hero"
          eyebrow="RESPONSE RECORDED"
          title={<em>Response sent.</em>}
          description={`${submission.title} has been updated and removed from the department queue.`}
          metaPrimary="Updated"
          metaSecondary="Department queue refreshed"
          icon={Check}
          statValue="Done"
          statLabel="response recorded"
          actions={(
            <Link to="/fact-finding/department" className="btn btn-outline"><ArrowLeft size={15} />Back to department queue</Link>
          )}
        />
      </div>
    );
  }

  return (
    <div className="live-page page-enter">
      <PageHeroBanner
        id="department-response-title"
        className="fact-finding-hero"
        eyebrow={`DEPARTMENT RESPONSE · ${submission.code || 'UNCODED'}`}
        title={submission.title}
        description={`${submission.category === 'student' ? 'Student project' : 'General innovation'} · Forwarded ${submission.forwardedAt ? formatDate(submission.forwardedAt) : 'recently'}`}
        metaPrimary={`Status: ${formatStage(submission.stage)}`}
        metaSecondary="Accept into review or return with a reason"
        icon={ClipboardCheck}
        statValue={caseFile.documents?.length ?? 0}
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
                  Open a guided walkthrough of reviewing and responding to a forwarded case.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Link to="/fact-finding/department" className="btn btn-outline"><ArrowLeft size={15} />Back to department queue</Link>
          </>
        )}
      />
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      <div className="detail-grid">
        <section id="department-response-summary" className="live-panel case-summary">
          <div className="live-panel-heading"><div><p className="eyebrow">SUBMISSION</p><h2>Project summary</h2></div></div>
          <div className="case-fields">
            <Field label="Purpose" value={submission.purpose} />
            <Field label="Problem addressed" value={submission.problemAddressed} />
          </div>
        </section>
        <aside className="detail-side">
          <section id="department-response-form" className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">RESPONSE</p><h2>Accept, decline, or send back</h2></div></div>
            <label className="form-field">Reason <span className="field-note">Required for decline or send back; optional for accept</span>
              <textarea rows={3} maxLength={2000} value={reason} onChange={(event) => { setReason(event.target.value); setReasonError(''); }} />
            </label>
            {reasonError && <p className="api-error" role="alert">{reasonError}</p>}
            <div className="form-actions" style={{ justifyContent: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" type="button" disabled={busy || !canAccept} onClick={() => void respond('IN_REVIEW', false)}>
                {busy ? <LoaderCircle size={14} className="spin" /> : <Check size={14} />}Accept
              </button>
              <button className="btn btn-outline" type="button" disabled={busy || !canSendBack} onClick={() => void respond('IN_FACT_FINDING', true)}>
                {busy ? <LoaderCircle size={14} className="spin" /> : <X size={14} />}Decline
              </button>
              <button className="btn btn-outline" type="button" disabled={busy || !canSendBack} onClick={() => void respond('IN_FACT_FINDING', true)}>
                {busy ? <LoaderCircle size={14} className="spin" /> : <Undo2 size={14} />}Send back
              </button>
            </div>
            <p className="live-note" style={{ marginTop: 10 }}>Accepting moves this case to In review. Declining or sending it back both return it for the coordinator to reassign — the submitter is never contacted directly from here.</p>
          </section>
        </aside>
      </div>
      <PageGuide guide={guide} steps={DEPARTMENT_RESPONSE_GUIDE_STEPS} label="Department response" titleId="department-response-tour" />
    </div>
  );
}

function Field({ label, value }) {
  return <div className="case-field"><span>{label}</span><p>{value}</p></div>;
}
