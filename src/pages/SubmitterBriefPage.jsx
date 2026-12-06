import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  ClipboardList,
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
import './SubmitterBriefPage.css';

// A coarse, 5-milestone view of the real 14-stage model (src/lib/case-status.js)
// — not every real stage gets its own slot; a stage with no slot of its own
// resolves to the nearest milestone still ahead of it. See STEPPER_FALLBACK in
// src/mocks/fixtures/submissions.js for the mock case file's own version of
// the same idea.
const STAGES = ['DRAFT', 'SUBMITTED', 'FORWARDED', 'IN_REVIEW', 'COMPLETED'];

function stageIndex(stage) {
  if (STAGES.includes(stage)) return STAGES.indexOf(stage);
  if (stage === 'AWAITING_INFORMATION') return STAGES.indexOf('SUBMITTED');
  // Legacy briefs recorded before the fact-finding step was removed.
  if (stage === 'IN_FACT_FINDING') return STAGES.indexOf('FORWARDED');
  if (stage === 'READY_FOR_REVIEW' || stage === 'RESUBMITTED' || stage === 'IMPROVEMENT_REQUESTED') return STAGES.indexOf('IN_REVIEW');
  if (['CONFIRMED_AS_PROJECT', 'AWAITING_PAYMENT', 'IN_PROGRESS', 'CLOSED'].includes(stage)) {
    return STAGES.indexOf('COMPLETED');
  }
  return STAGES.indexOf('SUBMITTED');
}

function stageLabel(stage) {
  if (stage === 'DRAFT') return 'Draft';
  if (stage === 'SUBMITTED' || stage === 'AWAITING_INFORMATION') return 'Received';
  if (stage === 'FORWARDED' || stage === 'IN_FACT_FINDING') return 'With department';
  if (stage === 'RESUBMITTED') return 'Resubmitted';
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
  const [loading, setLoading] = useState(() => Boolean(id) && !id.startsWith('local-'));
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState('');
  const [replyNotice, setReplyNotice] = useState('');
  const [replying, setReplying] = useState(false);
  const localOnly = id.startsWith('local-') || Boolean(brief?.localOnly);

  const load = useCallback(async (signal) => {
    if (!id || id.startsWith('local-')) return;
    try {
      let value;
      try {
        value = await backendApi.submitterSubmissionDetail(session.accessToken, id, signal);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 401) throw reason;
        if (reason instanceof DOMException && reason.name === 'AbortError') throw reason;
        value = await backendApi.submissionCaseFile(session.accessToken, id, signal);
      }
      const submission = value.submission;
      setCurrent({
        id: submission.id,
        code: submission.code,
        stage: submission.stage,
        title: submission.title,
        category: submission.category,
        purpose: submission.purpose,
        problemAddressed: submission.problemAddressed,
        informationRequestedNote: submission.informationRequestedNote ?? null,
        departmentName: submission.responsibleSectorName ?? getBrief(id)?.departmentName ?? null,
        studentNumber: submission.studentNumber,
        programme: submission.programme,
        supervisor: submission.supervisor,
        receivedAt: submission.receivedAt,
        updatedAt: submission.updatedAt,
      });
      setBackendDocuments(value.documents);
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
            stage: found.stage,
            title: found.title,
            category: found.category,
            purpose: found.purpose,
            problemAddressed: found.problemAddressed,
            informationRequestedNote: found.informationRequestedNote ?? null,
            departmentName: getBrief(id)?.departmentName ?? null,
            studentNumber: found.studentNumber,
            programme: found.programme,
            supervisor: found.supervisor,
            receivedAt: found.receivedAt,
            updatedAt: found.updatedAt,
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

  async function sendInformationReply(event) {
    event.preventDefault();
    const note = reply.trim();
    if (!note) {
      setReplyError('Enter your reply before sending it.');
      return;
    }

    setReplying(true);
    setReplyError('');
    setReplyNotice('');
    try {
      const updated = await backendApi.replySubmission(session.accessToken, id, { note });
      setCurrent((previous) => previous ? {
        ...previous,
        stage: updated.stage,
        informationRequestedNote: updated.informationRequestedNote ?? null,
        updatedAt: updated.updatedAt,
      } : previous);
      setReply('');
      setReplyNotice('Your reply was sent to reception. Your brief is back in the queue.');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      setReplyError(reason instanceof Error ? reason.message : 'Could not send your reply. Try again.');
    } finally {
      setReplying(false);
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
  const openRequests = brief?.infoRequests.filter((request) => request.status === 'OPEN') ?? [];
  const answeredRequests = brief?.infoRequests.filter((request) => request.status === 'ANSWERED') ?? [];

  return (
    <div className="live-page page-enter submitter-brief-page">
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
              <b>{stage === 'RESUBMITTED' && item === 'IN_REVIEW' ? 'Awaiting coordinator' : stageLabel(item)}</b>
            </li>;
          })}
        </ol>
        <div className="submitter-progress-meta">
          <span>Received: {current?.receivedAt ? formatDate(current.receivedAt) : (stage === 'DRAFT' ? 'Not yet' : 'Recorded')}</span>
          <span>Updated: {current?.updatedAt ? formatDate(current.updatedAt) : '—'}</span>
        </div>
      </section>}

      {openRequests.length > 0 && <div className="brief-alert" role="alert">
        <MessageSquare size={16} />
        <span><b>Action needed.</b> UniPod staff asked for more information. Answer the request below so the case can continue.</span>
      </div>}

      {!localOnly && (stage === 'AWAITING_INFORMATION' || replyNotice) && (
        <section className="live-panel submitter-information-reply" aria-labelledby="submitter-information-reply-title">
          <div className="live-panel-heading">
            <div>
              <p className="eyebrow">ACTION NEEDED</p>
              <h2 id="submitter-information-reply-title">Reply to this information request</h2>
            </div>
            <span className="submitter-information-reply-status">
              {replyNotice ? <Check size={14} /> : <MessageSquare size={14} />}
              {replyNotice ? 'Reply sent' : 'Awaiting your reply'}
            </span>
          </div>
          {!replyNotice && <div className="submitter-information-request">
            <span className="submitter-information-request-label">WHAT THE TEAM NEEDS</span>
            <p>{current?.informationRequestedNote || 'The receiving team has requested more information so your brief can continue.'}</p>
          </div>}
          {replyNotice ? (
            <p className="submitter-information-reply-success" role="status">{replyNotice}</p>
          ) : (
            <form onSubmit={sendInformationReply}>
              <label className="form-field">
                Your reply
                <span className="field-note">Required · up to 2,000 characters</span>
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={reply}
                  onChange={(event) => {
                    setReply(event.target.value);
                    setReplyError('');
                  }}
                  placeholder="Share the missing details or explain how you addressed the request."
                />
              </label>
              {replyError && <div className="api-error" role="alert"><CircleAlert size={15} />{replyError}</div>}
              <div className="submitter-information-reply-actions">
                <button className="btn btn-primary" type="submit" disabled={replying}>
                  {replying ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}
                  {replying ? 'Sending reply…' : 'Send reply to reception'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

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
            {backendDocuments.length > 0 && <ul className="document-list">
              {backendDocuments.map((document) => <li key={document.id}>
                <span><b>{document.name}</b><small>{formatStage(document.status)} · {formatDate(document.createdAt)}</small></span>
              </li>)}
            </ul>}
          </section>

          {localOnly && <section className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">INFORMATION REQUESTS</p><h2>Requests for more information</h2></div></div>
            {!brief?.infoRequests.length && <p className="live-empty">No requests for more information yet.</p>}
            {openRequests.map((request) => <InformationRequestCard
              key={request.id}
              request={request}
              onAnswered={refreshBrief}
              submissionId={id}
              respondedBy={session.subject}
            />)}
            {answeredRequests.length > 0 && <div className="answered-requests">
              <p className="eyebrow">ANSWERED</p>
              {answeredRequests.map((request) => <div key={request.id} className="info-request answered">
                <div className="info-request-head"><b>{request.message}</b><span>Answered</span></div>
                {request.items.length > 0 && <ul>{request.items.map((item) => <li key={item.id}>{item.label}</li>)}</ul>}
                {request.response && <p className="info-answer"><b>Your reply:</b> {request.response}</p>}
                <small>{request.respondedBy} · {formatDate(request.respondedAt)}</small>
              </div>)}
            </div>}
            <p className="field-note">
              Replies are saved in this browser until the backend supports a submitter reply thread. Staff can read the
              local record on this device.
            </p>
          </section>}

          <section className="live-panel">
            <div className="live-panel-heading"><div><p className="eyebrow">NEXT STEP</p><h2>Keep the case moving</h2></div></div>
            <div className="brief-next-step">
              <ShieldCheck size={17} />
              <p>{localOnly
                ? 'Ask reception to register this brief. Once it is a backend case, progress and information requests appear here.'
                : openRequests.length
                  ? 'Answer the open request above. The receiving officer will see your reply in the local record.'
                  : stage === 'RESUBMITTED'
                    ? 'Your resubmitted brief is waiting for the Innovation Coordinator to review it. No action is needed until you receive an update.'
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
