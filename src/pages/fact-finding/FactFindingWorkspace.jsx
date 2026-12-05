import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, CircleAlert, CircleHelp, FileCheck2, LoaderCircle, Undo2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PageGuide, usePageGuide } from '@/components/PageGuide';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import {
  factFindingKeys,
  useFactFindingQueue,
  useFactFindingCase,
  useCompleteFactFinding,
  useRequestImprovement,
  useStartFactFinding,
} from '@/hooks/useFactFinding';
import { backendApi } from '@/services/backend-api';
import { ApiError } from '@/services/api-client';
import { formatStage } from '@/lib/presentation';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const DOCUMENT_STATUS_OPTIONS = ['SUBMITTED', 'VERIFIED', 'ONE_FILE', 'NOT_REQUIRED'];

// The four fact-finding check questions (use-case spec, screen F2).
const CHECK_QUESTIONS = [
  { id: 'title', label: 'Is the title clear?' },
  { id: 'purpose', label: 'Is the purpose clear?' },
  { id: 'evidence', label: 'Is there enough evidence?' },
  { id: 'relevant', label: 'Is it relevant to the Hub?' },
];

const FACT_FINDING_WORKSPACE_GUIDE_KEY = 'fact-finding-workspace-guide-dismissed';

function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function defaultDueDate() {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return formatDateInput(date);
}

const FACT_FINDING_WORKSPACE_GUIDE_STEPS = [
  {
    target: '#fact-finding-queue',
    title: 'Pick a case',
    description: 'Select a case from the queue to load its summary, documents, and completeness checks.',
  },
  {
    target: '#fact-finding-assessment',
    title: 'Assess the case',
    description: 'Review the purpose, documents, and four check questions before deciding what happens next.',
  },
  {
    target: '#fact-finding-next-action',
    title: 'Record the next action',
    description: 'Add a note if needed, then request improvement or send the case on to review.',
  },
];

export function FactFindingWorkspace({ token, onUnauthorized }) {
  const { data: queue, isLoading: queueLoading, error: queueError } = useFactFindingQueue(token);
  const [selectedId, setSelectedId] = useState('');
  const guide = usePageGuide({
    storageKey: FACT_FINDING_WORKSPACE_GUIDE_KEY,
    steps: FACT_FINDING_WORKSPACE_GUIDE_STEPS,
    ready: !queueLoading && Boolean(queue?.length),
  });

  useEffect(() => {
    if (!selectedId && queue?.length) setSelectedId(queue[0].id);
  }, [queue, selectedId]);

  useEffect(() => {
    if (queueError instanceof ApiError && queueError.status === 401) onUnauthorized();
  }, [queueError, onUnauthorized]);

  return (
    <div className="live-page page-enter">
      <PageHeroBanner
        id="fact-finding-workspace-title"
        className="fact-finding-hero"
        eyebrow="FACT-FINDING OFFICER · FACT-FINDING"
        title={<>Assess a <em>case.</em></>}
        description="Check completeness and relevance, then send it on to review or back for improvement."
        metaPrimary={queueLoading ? 'Loading queue' : `${queue?.length ?? 0} cases in queue`}
        metaSecondary="Inspect documents & complete the four checks"
        icon={FileCheck2}
        statValue={queueLoading ? '—' : (queue?.length ?? 0)}
        statLabel="cases to assess"
        actions={(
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
                Open a guided walkthrough of selecting cases and recording fact-finding actions.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      />
      {queueError && !(queueError instanceof ApiError && queueError.status === 401) && (
        <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{queueError instanceof Error ? queueError.message : 'Could not load the fact-finding queue.'}</div>
      )}
      {queueLoading ? (
        <LoadingSkeleton label="Loading queue…" variant="table" />
      ) : !queue?.length ? (
        <p className="live-empty">Nothing is waiting for fact-finding right now.</p>
      ) : (
        <div className="queue-grid">
          <nav id="fact-finding-queue" className="queue-list" aria-label="Fact-finding queue">
            {queue.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`queue-row ${item.id === selectedId ? 'active' : ''}`}
                onClick={() => setSelectedId(item.id)}
                aria-current={item.id === selectedId}
              >
                <b>{item.title}</b>
                <small>{item.code || 'Uncoded'} · {formatStage(item.stage)}</small>
                <small className="queue-reason">{item.reason}</small>
              </button>
            ))}
          </nav>
          {selectedId && <AssessmentPanel token={token} id={selectedId} onUnauthorized={onUnauthorized} />}
        </div>
      )}
      <PageGuide guide={guide} steps={FACT_FINDING_WORKSPACE_GUIDE_STEPS} label="Fact-finding" titleId="fact-finding-workspace-tour" />
    </div>
  );
}

function AssessmentPanel({ token, id, onUnauthorized }) {
  const queryClient = useQueryClient();
  const { data: caseFile, isLoading, error } = useFactFindingCase(token, id);
  const startFactFinding = useStartFactFinding(token, id);
  const completeFactFinding = useCompleteFactFinding(token, id);
  const requestImprovement = useRequestImprovement(token, id);
  const [today] = useState(() => formatDateInput(new Date()));
  const [note, setNote] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [checklist, setChecklist] = useState(() => CHECK_QUESTIONS.map((question) => ({ ...question, checked: false })));
  const [documentBusyId, setDocumentBusyId] = useState('');
  const [documentError, setDocumentError] = useState('');

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) onUnauthorized();
  }, [error, onUnauthorized]);

  // Reset the checklist, note and deadline for each newly selected case.
  useEffect(() => {
    setChecklist(CHECK_QUESTIONS.map((question) => ({ ...question, checked: false })));
    setNote('');
    setDueDate(defaultDueDate());
  }, [id]);

  if (isLoading) return <section className="live-panel"><LoadingSkeleton label="Loading case…" variant="detail" /></section>;
  if (!caseFile) return <section className="live-panel"><p className="live-empty">Select a case to begin.</p></section>;

  const { submission, documents, capabilities } = caseFile;
  const stage = submission.stage;
  const isInFactFinding = stage === 'IN_FACT_FINDING';
  const canStartFactFinding = stage === 'FORWARDED';
  const busy = startFactFinding.isPending || completeFactFinding.isPending || requestImprovement.isPending;
  const uncheckedQuestions = checklist.filter((question) => !question.checked);
  // "Needs more information requires at least one missing item or note" (F2).
  const canRequestImprovement = uncheckedQuestions.length > 0 || note.trim().length > 0;

  function composedNote() {
    if (note.trim()) return note.trim();
    if (uncheckedQuestions.length) return `Needs attention: ${uncheckedQuestions.map((question) => question.label).join('; ')}`;
    return undefined;
  }

  function factFindingAnswers() {
    const checked = Object.fromEntries(checklist.map((question) => [question.id, question.checked]));
    return {
      titleClear: checked.title,
      purposeClear: checked.purpose,
      evidenceEnough: checked.evidence,
      relevantToHub: checked.relevant,
      missingItems: composedNote(),
    };
  }

  function requestedChanges() {
    const labels = uncheckedQuestions.map((question) => question.label);
    if (labels.length) return labels;
    const fallback = note.trim();
    return fallback ? [fallback] : [];
  }

  function toggleCheck(questionId) {
    setChecklist((current) => current.map((question) => (
      question.id === questionId ? { ...question, checked: !question.checked } : question
    )));
  }

  async function updateDocumentStatus(documentId, status) {
    setDocumentBusyId(documentId);
    setDocumentError('');
    try {
      const updatedCaseFile = await backendApi.updateDocumentStatus(
        token,
        id,
        documentId,
        { status, version: submission.version },
      );
      if (updatedCaseFile?.submission && Array.isArray(updatedCaseFile.documents)) {
        queryClient.setQueryData(factFindingKeys.case(token, id), updatedCaseFile);
      } else {
        await queryClient.invalidateQueries({ queryKey: factFindingKeys.case(token, id) });
      }
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else setDocumentError(reason instanceof Error ? reason.message : 'Could not update this document.');
    } finally {
      setDocumentBusyId('');
    }
  }

  return (
    <section id="fact-finding-assessment" className="live-panel">
      <div className="live-panel-heading">
        <div><p className="eyebrow">CASE · {submission.code || 'UNCODED'}</p><h2>{submission.title}</h2></div>
        <Link to={`/fact-finding/cases/${id}`}>Open case file <ArrowUpRight size={14} /></Link>
      </div>
      <div className="case-fields">
        <div className="case-field"><span>Purpose</span><p>{submission.purpose}</p></div>
        <div className="case-field"><span>Problem addressed</span><p>{submission.problemAddressed}</p></div>
      </div>
      <div className="requirement-block" style={{ marginTop: 16 }}>
        <h3 style={{ margin: '0 0 10px', fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.08em' }}>Documents</h3>
        {documentError && <p className="api-error" role="alert">{documentError}</p>}
        {documents.length ? (
          <ul className="document-list">
            {documents.map((document) => (
              <li key={document.id}>
                <span><b>{document.name}</b><small>{formatStage(document.status)}</small></span>
                {capabilities.updateDocumentStatus.enabled && (
                  <Select
                    value={document.status}
                    disabled={documentBusyId === document.id}
                    onValueChange={(value) => void updateDocumentStatus(document.id, value)}
                  >
                    <SelectTrigger aria-label={`Update ${document.name} status`} className="submission-detail-select-trigger"><SelectValue /></SelectTrigger>
                    <SelectContent className="submission-select-content submission-detail-select-content" sideOffset={6}>
                      {DOCUMENT_STATUS_OPTIONS.map((value) => <SelectItem key={value} value={value}>{formatStage(value)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="live-empty">No documents have been added to this case.</p>}
      </div>
      {startFactFinding.isSuccess && startFactFinding.data?.submission?.id === submission.id && (
        <p className="live-note" role="status">Fact-finding started.</p>
      )}
      {canStartFactFinding && (
        <div id="fact-finding-next-action" className="next-action-card" style={{ marginTop: 16 }}>
          <p className="form-section-title" style={{ margin: 0 }}>Next action</p>
          <p className="live-empty" style={{ margin: '8px 0 0' }}>
            This case has been forwarded but fact-finding has not started. Start the check before recording an outcome.
          </p>
          {startFactFinding.isError && (
            <div className="api-error api-error-banner" role="alert">
              <CircleAlert size={17} />
              {startFactFinding.error instanceof Error ? startFactFinding.error.message : 'Could not start fact-finding.'}
            </div>
          )}
          <div className="form-actions">
            <button
              className="btn btn-primary"
              type="button"
              disabled={busy}
              onClick={() => void startFactFinding.mutateAsync(caseFile)}
            >
              {startFactFinding.isPending ? <LoaderCircle size={15} className="spin" /> : <FileCheck2 size={15} />}
              Start fact-finding
            </button>
          </div>
        </div>
      )}
      {isInFactFinding && (
        <>
          <div className="requirement-block" style={{ marginTop: 16 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.08em' }}>Completeness check</h3>
            <div className="checklist">
              {checklist.map((question) => (
                <label className="checklist-item" key={question.id}>
                  <input type="checkbox" checked={question.checked} onChange={() => toggleCheck(question.id)} />
                  <span className="checklist-item-body"><b>{question.label}</b></span>
                </label>
              ))}
            </div>
          </div>
          <div id="fact-finding-next-action" className="next-action-card" style={{ marginTop: 16 }}>
            <p className="form-section-title" style={{ margin: 0 }}>Next action</p>
            <label className="form-field" style={{ margin: '8px 0 0' }}>Note anything missing <span className="field-note">Optional — filled in from the checklist above if left blank</span>
              <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Describe what's missing or unclear" />
            </label>
            <label className="form-field" style={{ margin: '8px 0 0' }}>Deadline for the applicant <span className="field-note">Required when requesting improvement</span>
              <input type="date" min={today} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </label>
            {(completeFactFinding.isError || requestImprovement.isError) && (
              <div className="api-error api-error-banner" role="alert">
                <CircleAlert size={17} />
                {(completeFactFinding.error ?? requestImprovement.error) instanceof Error
                  ? (completeFactFinding.error ?? requestImprovement.error).message
                  : 'Could not record this action.'}
              </div>
            )}
            {(completeFactFinding.isSuccess || requestImprovement.isSuccess) && <p className="live-note" role="status">Recorded.</p>}
            <div className="form-actions">
              <button
                className="btn btn-outline"
                type="button"
                disabled={busy || !canRequestImprovement || !dueDate}
                title={canRequestImprovement ? undefined : 'Tick what needs attention, or add a note, before requesting improvement.'}
                onClick={() => void requestImprovement.mutateAsync({
                  caseFile,
                  answers: factFindingAnswers(),
                  guidanceNote: composedNote(),
                  dueDate,
                  requestedChanges: requestedChanges(),
                })}
              >
                {requestImprovement.isPending ? <LoaderCircle size={15} className="spin" /> : <Undo2 size={15} />}
                Request improvement
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy || uncheckedQuestions.length > 0}
                title={uncheckedQuestions.length ? 'Clear all four checks before sending the case to review.' : undefined}
                onClick={() => void completeFactFinding.mutateAsync({ answers: factFindingAnswers() })}
              >
                {completeFactFinding.isPending ? <LoaderCircle size={15} className="spin" /> : <FileCheck2 size={15} />}
                Send to review
              </button>
            </div>
          </div>
        </>
      )}
      {!canStartFactFinding && !isInFactFinding && (
        <div className="next-action-card" style={{ marginTop: 16 }}>
          <p className="form-section-title" style={{ margin: 0 }}>Next action</p>
          <p className="live-empty" style={{ margin: '8px 0 0' }}>
            This case is not awaiting fact-finding, so no fact-finding action can be recorded.
          </p>
        </div>
      )}
    </section>
  );
}
