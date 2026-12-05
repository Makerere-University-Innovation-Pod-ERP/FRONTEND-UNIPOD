import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  ClipboardList,
  Download,
  FileText,
  LoaderCircle,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, backendApi } from '@/services/backend-api';
import {
  answerInformationRequest,
  BRIEF_TYPE_LABELS,
  documentChecklist,
  formatFileSize,
  getBrief,
  inferBriefType,
} from '@/lib/brief';
import { formatDate, formatStage } from '@/lib/presentation';

// A coarse, 5-milestone view of the real 14-stage model (src/lib/case-status.js)
// — not every real stage gets its own slot; a stage with no slot of its own
// resolves to the nearest milestone still ahead of it. See STEPPER_FALLBACK in
// src/mocks/fixtures/submissions.js for the mock case file's own version of
// the same idea.
const STAGES = ['DRAFT', 'SUBMITTED', 'IN_FACT_FINDING', 'IN_REVIEW', 'COMPLETED'];

function stageIndex(stage) {
  if (STAGES.includes(stage)) return STAGES.indexOf(stage);
  if (stage === 'AWAITING_INFORMATION') return STAGES.indexOf('SUBMITTED');
  if (stage === 'FORWARDED' || stage === 'RESUBMITTED') return STAGES.indexOf('IN_FACT_FINDING');
  if (stage === 'READY_FOR_REVIEW' || stage === 'IMPROVEMENT_REQUESTED') return STAGES.indexOf('IN_REVIEW');
  if (['CONFIRMED_AS_PROJECT', 'AWAITING_PAYMENT', 'IN_PROGRESS', 'CLOSED'].includes(stage)) {
    return STAGES.indexOf('COMPLETED');
  }
  return STAGES.indexOf('SUBMITTED');
}

function stageLabel(stage) {
  if (stage === 'DRAFT') return 'Draft';
  if (stage === 'SUBMITTED' || stage === 'AWAITING_INFORMATION') return 'Received';
  if (stage === 'FORWARDED' || stage === 'IN_FACT_FINDING' || stage === 'RESUBMITTED') return 'Fact-finding';
  if (stage === 'READY_FOR_REVIEW' || stage === 'IN_REVIEW' || stage === 'IMPROVEMENT_REQUESTED') return 'Under review';
  if (stage === 'COMPLETED' || stage === 'CONFIRMED_AS_PROJECT' || stage === 'AWAITING_PAYMENT' || stage === 'IN_PROGRESS') {
    return 'Decision';
  }
  if (stage === 'CLOSED') return 'Closed';
  return formatStage(stage);
}

export function SubmitterBriefPage({ session, onUnauthorized }) {
  const { id = '' } = useParams();
  const [brief, setBrief] = useState(() => getBrief(id));
  const [current, setCurrent] = useState(null);
  const [backendDocuments, setBackendDocuments] = useState([]);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(id) && !id.startsWith('local-'));
  const [error, setError] = useState('');
  const localOnly = id.startsWith('local-') || Boolean(brief?.localOnly);

  const load = useCallback(async (signal) => {
    if (!id || id.startsWith('local-')) return;
    try {
      let value;
      value = await backendApi.caseFile(session.accessToken, id, signal);
      const submission = value.submission;
      setCurrent({
        id: submission.id,
        code: value.reference ?? submission.code,
        projectCode: submission.projectCode ?? null,
        briefVersion: submission.briefVersion ?? submission.version ?? null,
        stage: submission.stage,
        title: submission.title,
        category: submission.category,
        purpose: submission.purpose,
        problemAddressed: submission.problemAddressed,
        departmentName: submission.responsibleSectorName ?? getBrief(id)?.departmentName ?? null,
        studentNumber: submission.studentNumber,
        programme: submission.programme,
        supervisor: submission.supervisor,
        receivedAt: submission.receivedAt,
        updatedAt: submission.updatedAt,
        versions: Array.isArray(value.versions) ? value.versions : null,
        stageHistory: value.stageHistory ?? [],
        activity: value.activity ?? null,
        openRequests: value.openRequests ?? [],
        openRefinementRequest: value.openRefinementRequest ?? null,
      });
      setBackendDocuments(value.documents ?? []);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        onUnauthorized();
        return;
      }
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      try {
        const page = await backendApi.submitterSubmissions(session.accessToken, { page: 0, size: 100 }, signal);
        const found = page.items.find((item) => item.id === id);
        if (found) {
          setCurrent({
            id: found.id,
            code: found.code,
            projectCode: found.projectCode ?? null,
            briefVersion: found.briefVersion ?? null,
            stage: found.stage,
            title: found.title,
            category: found.category,
            purpose: found.purpose,
            problemAddressed: found.problemAddressed,
            departmentName: getBrief(id)?.departmentName ?? null,
            studentNumber: found.studentNumber,
            programme: found.programme,
            supervisor: found.supervisor,
            receivedAt: found.receivedAt,
            updatedAt: found.updatedAt,
            versions: null,
            stageHistory: [],
            activity: null,
            openRequests: [],
            openRefinementRequest: null,
          });
        } else if (!getBrief(id)) {
          setError('This brief could not be found.');
        }
      } catch (fallbackReason) {
        if (fallbackReason instanceof ApiError && fallbackReason.status === 401) onUnauthorized();
        else if (!(fallbackReason instanceof DOMException && fallbackReason.name === 'AbortError')) {
          setError(fallbackReason instanceof Error ? fallbackReason.message : 'Could not load this brief.');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [id, session.accessToken, onUnauthorized]);

  useEffect(() => {
    if (!id || id.startsWith('local-')) return;
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [id, load]);

  function refreshBrief() {
    setBrief(getBrief(id));
  }

  async function downloadDocument(documentItem) {
    setDownloadingDocumentId(documentItem.id);
    setError('');
    try {
      const file = await backendApi.downloadDocument(session.accessToken, id, documentItem.id);
      const fileUrl = URL.createObjectURL(file);
      const link = window.document.createElement('a');
      link.href = fileUrl;
      link.download = documentItem.originalFilename || documentItem.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 0);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else setError(reason instanceof Error ? reason.message : 'Could not download this document.');
    } finally {
      setDownloadingDocumentId(null);
    }
  }

  if (loading && !current && !brief) {
    return <div className="live-loading"><LoaderCircle className="spin" size={22} />Loading your brief…</div>;
  }
  if (!current && !brief) {
    return <div className="live-page">
      <Link to="/my-submissions" className="back-link"><ArrowLeft size={15} />Back to my submissions</Link>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      <p className="live-empty">No brief details are available for this case.</p>
    </div>;
  }

  const type = brief?.type ?? inferBriefType(current?.category);
  const stage = current?.stage ?? 'DRAFT';
  const reference = current?.code || brief?.trackingReference || null;
  const checklist = brief ? documentChecklist(brief.type, brief.documents) : [];
  const openRequests = localOnly
    ? brief?.infoRequests.filter((request) => request.status === 'OPEN') ?? []
    : current?.openRequests ?? [];
  const openRefinementRequest = localOnly ? null : current?.openRefinementRequest;
  const answeredRequests = brief?.infoRequests.filter((request) => request.status === 'ANSWERED') ?? [];
  const hasPendingAction = openRequests.length > 0 || Boolean(openRefinementRequest);
  const activityItems = current?.activity?.availability === 'AVAILABLE'
    ? current.activity.items
    : [];
  const stageHistory = current?.stageHistory ?? [];
  const previousVersions = current?.versions;
  const briefVersion = current?.briefVersion;

  return (
    <div className="live-page page-enter">
      <Link to="/my-submissions" className="back-link"><ArrowLeft size={15} />Back to my submissions</Link>

      <div className="live-page-heading detail-heading">
        <div>
          <p className="eyebrow">MY BRIEF · {reference || (localOnly ? 'SAVED IN THIS BROWSER' : 'NO REFERENCE YET')}</p>
          <h1>{brief?.title || current?.title || 'Your brief'}</h1>
          <p>
            {BRIEF_TYPE_LABELS[type]}
            {brief?.departmentName ? ` · ${brief.departmentName}` : ''}
            {' · '}{localOnly ? 'Not registered yet' : formatStage(stage)}
          </p>
        </div>
        <div className="detail-heading-actions">
          {reference && <span className="confirmation-reference">{reference}</span>}
          <span className={`stage-pill stage-${(localOnly ? 'draft' : stage).toLowerCase()}`}>{localOnly ? 'Saved locally' : stageLabel(stage)}</span>
        </div>
      </div>

      {localOnly && <div className="brief-alert" role="alert">
        <CircleAlert size={16} />
        <span>
          This brief is stored in this browser only. Reception has not received it and no tracking reference has been
          issued. Keep this browser profile available until the backend accepts submitter accounts.
        </span>
      </div>}
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}

      {!localOnly && <section className="live-panel brief-progress-panel">
        <p className="eyebrow">PROGRESS</p>
        <ol className="submitter-stepper">
          {STAGES.map((item, index) => {
            const currentIndex = stageIndex(stage);
            const state = index < currentIndex ? 'complete' : index === currentIndex ? 'current' : 'upcoming';
            return <li key={item} className={`step-${state}`}>
              <span>{state === 'complete' ? <Check size={12} /> : `0${index + 1}`}</span>
              <b>{stageLabel(item)}</b>
            </li>;
          })}
        </ol>
        <div className="submitter-progress-meta">
          <span>Received: {current?.receivedAt ? formatDate(current.receivedAt) : (stage === 'DRAFT' ? 'Not yet' : 'Recorded')}</span>
          <span>Updated: {current?.updatedAt ? formatDate(current.updatedAt) : '—'}</span>
        </div>
      </section>}

      {hasPendingAction && <div className="brief-alert" role="alert">
        <MessageSquare size={16} />
        <span><b>Action needed.</b> UniPod staff asked you to provide information or improve your brief. Review the request below and send your response.</span>
      </div>}

      <div className="detail-grid">
        <section className="live-panel case-summary">
          <div className="live-panel-heading"><div><p className="eyebrow">BRIEF</p><h2>What you submitted</h2></div></div>
          <div className="case-fields">
            <div className="case-field"><span>Purpose</span><p>{brief?.purpose || current?.purpose || '—'}</p></div>
            <div className="case-field"><span>Problem or need</span><p>{brief?.problemAddressed || current?.problemAddressed || '—'}</p></div>
            <div className="form-grid">
              <div className="case-field"><span>Receiving department</span><p>{brief?.departmentName || current?.departmentName || 'Not specified'}</p></div>
              <div className="case-field"><span>Tracking reference</span><p>{reference || 'Pending — reception issues it on registration.'}</p></div>
            </div>
            {current?.projectCode && <div className="case-field"><span>Project code</span><p>{current.projectCode}</p></div>}
            {(type === 'student' || current?.studentNumber) && <div className="form-grid">
              <div className="case-field"><span>Student number</span><p>{current?.studentNumber || '—'}</p></div>
              <div className="case-field"><span>Programme</span><p>{current?.programme || '—'}</p></div>
            </div>}
            {(type === 'student' || current?.supervisor) && <div className="case-field"><span>Supervisor</span><p>{current?.supervisor || '—'}</p></div>}
          </div>

          <div className="case-action">
            <p className="form-section-title">Rules</p>
            {brief ? <div className="case-fields">
              <div className="case-field"><span>UniPod general rules</span><p>{brief.rules.general ? `Accepted ${formatDate(brief.rules.acceptedAt)}` : 'Not recorded'}</p></div>
              {brief.rules.departmentName && <div className="case-field"><span>{brief.rules.departmentName} rules</span><p>{brief.rules.departmentRules ? 'Accepted' : 'Not recorded'}</p></div>}
            </div> : <p className="live-note">Rule acceptance is not stored for this case.</p>}
          </div>
        </section>

        <aside className="detail-side">
          <section className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">DOCUMENTS</p><h2>Checklist</h2></div></div>
            {checklist.length ? <ul className="summary-checklist">
              {checklist.map((item) => <li key={item.kind} className={item.present ? 'present' : item.required ? 'missing' : ''}>
                <span>{item.present ? <Check size={12} /> : <ClipboardList size={12} />}</span>
                <b>{item.kind}</b>
                <small>{item.required ? 'Required' : 'Optional'}{item.present ? ' · attached' : item.required ? ' · missing' : ' · not provided'}</small>
              </li>)}
            </ul> : <p className="live-note">No local document checklist is stored for this case.</p>}
            {brief && brief.documents.length > 0 && <ul className="doc-attached-list">
              {brief.documents.map((document) => <li key={document.id}>
                <span><b>{document.name}</b><small>{document.kind}{document.fileName ? ` · ${document.fileName}` : ''}{document.fileSize ? ` · ${formatFileSize(document.fileSize)}` : ''}</small></span>
              </li>)}
            </ul>}
            {backendDocuments.length > 0 && <ul className="document-list submitter-document-list">
              {backendDocuments.map((document) => <li key={document.id}>
                <span>
                  <b>{document.name}</b>
                  <small>
                    {formatStage(document.status)} · {formatDate(document.createdAt)}
                    {document.version ? ` · Version ${document.version}` : ''}
                    {document.originalFilename ? ` · ${document.originalFilename}` : ''}
                  </small>
                </span>
                {document.fileReference && <button
                  className="btn btn-outline document-download-button"
                  type="button"
                  aria-label={`Download ${document.originalFilename || document.name}`}
                  disabled={Boolean(downloadingDocumentId)}
                  onClick={() => void downloadDocument(document)}
                >
                  {downloadingDocumentId === document.id
                    ? <LoaderCircle size={13} className="spin" />
                    : <Download size={13} />}
                  Download
                </button>}
              </li>)}
            </ul>}
          </section>

          <section className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">REQUESTS FOR YOU</p><h2>Information or improvements</h2></div></div>
            {!openRequests.length && !openRefinementRequest && !answeredRequests.length && <p className="live-empty">No requests for more information or improvements yet.</p>}
            {localOnly && openRequests.map((request) => <InformationRequestCard
              key={request.id}
              request={request}
              onAnswered={refreshBrief}
              submissionId={id}
              respondedBy={session.subject}
            />)}
            {!localOnly && openRequests.map((request) => <div key={request.id} className="info-request open">
              <div className="info-request-head"><b>{request.label}</b><span>{request.kind === 'DOCUMENT' ? 'Document' : 'Information'}</span></div>
              {request.message && <p>{request.message}</p>}
              {request.reason && <p><b>Reason:</b> {request.reason}</p>}
              {request.dueAt && <small><b>Due:</b> {formatDate(request.dueAt)} · Requested by {request.requestedBy}</small>}
            </div>)}
            {openRefinementRequest && <div className="info-request open">
              <div className="info-request-head"><b>Requested improvements</b><span>Due {formatDate(openRefinementRequest.dueDate)}</span></div>
              <p>{openRefinementRequest.guidanceNote}</p>
              {openRefinementRequest.requestedChanges?.length > 0 && <ul>
                {openRefinementRequest.requestedChanges.map((change) => <li key={change}>{change}</li>)}
              </ul>}
              <small>Requested by {openRefinementRequest.requestedBy}</small>
            </div>}
            {hasPendingAction && !localOnly && <Link className="btn btn-primary" to={`/submissions/${id}/respond`}>
              <Send size={14} />Respond and send back
            </Link>}
            {answeredRequests.length > 0 && <div className="answered-requests">
              <p className="eyebrow">ANSWERED</p>
              {answeredRequests.map((request) => <div key={request.id} className="info-request answered">
                <div className="info-request-head"><b>{request.message}</b><span>Answered</span></div>
                {request.items.length > 0 && <ul>{request.items.map((item) => <li key={item.id}>{item.label}</li>)}</ul>}
                {request.response && <p className="info-answer"><b>Your reply:</b> {request.response}</p>}
                <small>{request.respondedBy} · {formatDate(request.respondedAt)}</small>
              </div>)}
            </div>}
            {localOnly && <p className="field-note">Replies for this browser-only draft are saved locally.</p>}
          </section>

          {!localOnly && <section className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">HISTORY</p><h2>Actions on your brief</h2></div></div>
            {activityItems.length > 0 ? <ol className="history-list" aria-label="Actions on your brief">
              {activityItems.map((item, index) => <li key={`${item.occurredAt}-${item.action}-${index}`}>
                <span className="history-dot" />
                <b>{formatStage(item.action)}</b>
                <small>{item.actor} · {formatDate(item.occurredAt)}</small>
                <p>{item.summary}</p>
              </li>)}
            </ol> : stageHistory.length > 0 ? <ol className="history-list" aria-label="Stage history">
              {stageHistory.map((entry) => <li key={`${entry.changedAt}-${entry.toStage}`}>
                <span className="history-dot" />
                <b>{formatStage(entry.toStage)}</b>
                <small>{entry.changedBy} · {formatDate(entry.changedAt)}</small>
              </li>)}
            </ol> : <p className="live-empty">{current?.activity?.availability === 'NOT_CONFIGURED'
              ? 'Action history is not available for this brief yet.'
              : 'No actions have been recorded yet.'}</p>}
          </section>}

          {!localOnly && <section className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">VERSIONS</p><h2>Brief history</h2></div></div>
            <p className="live-note">{briefVersion
              ? `Current version: ${briefVersion}`
              : 'Current version number is not available from the case service yet.'}</p>
            {previousVersions === null
              ? <p className="live-empty">Version history is not available from the case service yet.</p>
              : previousVersions.length === 0
                ? <p className="live-empty">{briefVersion > 1
                  ? 'Previous versions are not available from the case service yet.'
                  : briefVersion === 1
                    ? 'This is the first version of your brief.'
                    : 'Previous versions are not available from the case service yet.'}</p>
                : <ol className="brief-version-list">
                  {previousVersions.slice().sort((first, second) => second.version - first.version).map((version) => (
                    <li key={version.version}>
                      <div className="brief-version-heading">
                        <b>Version {version.version}</b>
                        {version.changedAt && <small>{formatDate(version.changedAt)}</small>}
                      </div>
                      {version.changeNote && <p><b>Your change note:</b> {version.changeNote}</p>}
                      <dl>
                        <div><dt>Title</dt><dd>{version.title}</dd></div>
                        <div><dt>Purpose</dt><dd>{version.purpose}</dd></div>
                        <div><dt>Problem or need</dt><dd>{version.problemAddressed}</dd></div>
                        {version.expectedResult && <div><dt>Expected result</dt><dd>{version.expectedResult}</dd></div>}
                      </dl>
                    </li>
                  ))}
                </ol>}
          </section>}

          <section className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">NEXT STEP</p><h2>Keep the case moving</h2></div></div>
            <div className="brief-next-step">
              <ShieldCheck size={17} />
              <p>{localOnly
                ? 'Ask reception to register this brief. Once it is a backend case, progress and information requests appear here.'
                : hasPendingAction
                  ? 'Review the request above and send back your response before the due date.'
                  : 'No action is needed right now. Reception and the receiving department will contact you if anything else is required.'}</p>
            </div>
            <Link className="btn btn-outline" to="/submissions/new"><FileText size={14} />Submit another brief<ArrowRight size={14} /></Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

function InformationRequestCard({ request, submissionId, respondedBy, onAnswered }) {
  const [response, setResponse] = useState('');
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    if (!response.trim()) {
      setError('Describe the information or document you are providing.');
      return;
    }
    const updated = answerInformationRequest(submissionId, request.id, response, respondedBy);
    if (!updated) {
      setError('The local brief could not be updated. Reload the page and try again.');
      return;
    }
    setResponse('');
    setError('');
    onAnswered();
  }

  return <div className="info-request open">
    <div className="info-request-head">
      <b>{request.message}</b>
      <span>Open</span>
    </div>
    <small>{request.requestedBy} · {formatDate(request.requestedAt)}</small>
    {request.items.length > 0 && <ul>{request.items.map((item) => <li key={item.id}>{item.label}</li>)}</ul>}
    <form className="info-request-reply" onSubmit={submit}>
      <label className="form-field">Your reply
        <textarea rows={3} maxLength={3000} value={response} onChange={(event) => setResponse(event.target.value)} placeholder="Provide the requested information or say which document you have attached." />
      </label>
      {error && <div className="api-error" role="alert">{error}</div>}
      <button className="btn btn-primary" type="submit"><Send size={14} />Send reply</button>
    </form>
  </div>;
}
