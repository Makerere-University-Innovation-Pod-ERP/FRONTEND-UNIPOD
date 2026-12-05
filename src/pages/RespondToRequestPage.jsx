import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CircleAlert, LoaderCircle, Send } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { ApiError, backendApi } from '@/services/backend-api';
import { formatFileSize } from '@/lib/brief';
import { formatDate } from '@/lib/presentation';

const MAX_FILE_SIZE = 15 * 1024 * 1024;

function getErrorMessage(reason, fallback) {
  return reason instanceof Error ? reason.message : fallback;
}

export function RespondToRequestPage({ token, onUnauthorized }) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [caseFile, setCaseFile] = useState(null);
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [problemAddressed, setProblemAddressed] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [programme, setProgramme] = useState('');
  const [supervisor, setSupervisor] = useState('');
  const [serviceRequested, setServiceRequested] = useState('');
  const [department, setDepartment] = useState('');
  const [preferredAt, setPreferredAt] = useState('');
  const [responseNote, setResponseNote] = useState('');
  const [documentFiles, setDocumentFiles] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (signal) => {
    try {
      const current = await backendApi.caseFile(token, id, signal);
      setCaseFile(current);
      const submission = current.submission;
      setTitle(submission.title ?? '');
      setPurpose(submission.purpose ?? '');
      setProblemAddressed(submission.problemAddressed ?? '');
      setExpectedResult(submission.expectedResult ?? '');
      setStudentNumber(submission.studentNumber ?? '');
      setProgramme(submission.programme ?? '');
      setSupervisor(submission.supervisor ?? '');
      setServiceRequested(submission.serviceRequested ?? '');
      setDepartment(submission.department ?? '');
      setPreferredAt(submission.preferredAt ?? '');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError(getErrorMessage(reason, 'Could not load this case.'));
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

  async function submit(event) {
    event.preventDefault();
    if (!caseFile) return;
    setError('');

    if (caseFile.submission.stage === 'AWAITING_INFORMATION') {
      const openRequests = caseFile.openRequests ?? [];
      const documentRequests = openRequests.filter((request) => request.kind === 'DOCUMENT');
      const informationRequests = openRequests.filter((request) => request.kind === 'INFORMATION');
      const missingDocument = documentRequests.find((request) => !documentFiles[request.id]);
      if (missingDocument) {
        setError(`Upload the requested ${missingDocument.label} before sending this back.`);
        return;
      }
      if (informationRequests.length > 0 && !responseNote.trim()) {
        setError('Provide the information requested before sending this back.');
        return;
      }
      if (!responseNote.trim() && documentRequests.length === 0) {
        setError('Provide the requested information or upload a requested document.');
        return;
      }

      const selectedFiles = documentRequests
        .map((request) => ({ request, file: documentFiles[request.id] }))
        .filter(({ file }) => file instanceof File);
      const oversizedFile = selectedFiles.find(({ file }) => file.size > MAX_FILE_SIZE);
      if (oversizedFile) {
        setError(`${oversizedFile.file.name} is larger than the 15 MB limit.`);
        return;
      }

      const formData = new FormData();
      if (responseNote.trim()) formData.set('note', responseNote.trim());
      selectedFiles.forEach(({ request, file }) => {
        formData.append('files', file);
        formData.append('documentItemIds', request.id);
      });

      setBusy(true);
      try {
        await backendApi.respondToInformationRequest(token, id, formData);
        navigate(`/submissions/${id}`);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else setError(getErrorMessage(reason, 'Could not send the requested information.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (caseFile.submission.stage === 'IMPROVEMENT_REQUESTED') {
      if (!responseNote.trim()) {
        setError('Describe what you changed before sending this back.');
        return;
      }
      setBusy(true);
      try {
        await backendApi.submitImprovedVersion(token, id, {
          title: title.trim(),
          purpose: purpose.trim(),
          problemAddressed: problemAddressed.trim(),
          expectedResult: expectedResult.trim(),
          ...(studentNumber.trim() ? { studentNumber: studentNumber.trim() } : {}),
          ...(programme.trim() ? { programme: programme.trim() } : {}),
          ...(supervisor.trim() ? { supervisor: supervisor.trim() } : {}),
          ...(serviceRequested.trim() ? { serviceRequested: serviceRequested.trim() } : {}),
          ...(department.trim() ? { department: department.trim() } : {}),
          ...(preferredAt ? { preferredAt: new Date(preferredAt).toISOString() } : {}),
          note: responseNote.trim(),
        });
        navigate(`/submissions/${id}`);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else setError(getErrorMessage(reason, 'Could not send the improved version.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    setError('This brief is no longer waiting for a response.');
  }

  if (loading) return <div className="live-page"><LoadingSkeleton label="Loading request…" variant="detail" /></div>;
  if (!caseFile) {
    return (
      <div className="live-page">
        <Link to={`/submissions/${id}`} className="back-link"><ArrowLeft size={15} />Back to my brief</Link>
        {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      </div>
    );
  }

  const submission = caseFile.submission;
  const isInformationRequest = submission.stage === 'AWAITING_INFORMATION';
  const isImprovementRequest = submission.stage === 'IMPROVEMENT_REQUESTED';
  const openRequests = (caseFile.openRequests ?? []).filter((request) => request.status === 'OPEN');
  const documentRequests = openRequests.filter((request) => request.kind === 'DOCUMENT');
  const refinementRequest = caseFile.openRefinementRequest;
  const snapshot = submission.previousVersionSnapshot;

  return (
    <div className="live-page page-enter">
      <Link to={`/submissions/${id}`} className="back-link"><ArrowLeft size={15} />Back to my brief</Link>
      <div className="live-page-heading compact-heading">
        <div>
          <p className="eyebrow">RESPOND TO A REQUEST · {caseFile.reference || submission.code}</p>
          <h1>{isInformationRequest ? 'Provide the requested information.' : 'Improve your brief.'}</h1>
          <p>{isInformationRequest
            ? 'Review each item, attach the missing documents or answer the questions, then send the brief back to Reception.'
            : 'Review the requested changes, revise your brief and explain what changed before sending it back.'}</p>
        </div>
      </div>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}

      {isInformationRequest && (
        <form className="live-panel create-form" onSubmit={submit}>
          <div className="live-panel-heading">
            <div><p className="eyebrow">REQUEST DETAILS</p><h2>What Reception needs</h2></div>
          </div>
          {openRequests.length ? openRequests.map((request) => (
            <section className="info-request open" key={request.id}>
              <div className="info-request-head">
                <b>{request.label}</b>
                <span>{request.kind === 'DOCUMENT' ? 'Document' : 'Information'}</span>
              </div>
              {request.message && <p>{request.message}</p>}
              {request.reason && <p><b>Reason:</b> {request.reason}</p>}
              {request.dueAt && <small><b>Due:</b> {formatDate(request.dueAt)} · Requested by {request.requestedBy}</small>}
              {request.kind === 'DOCUMENT' && (
                <label className="form-field">
                  Upload {request.label}
                  <input
                    type="file"
                    aria-label={`File for ${request.label}`}
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      setDocumentFiles((previous) => ({ ...previous, [request.id]: file }));
                      setError('');
                    }}
                  />
                  {documentFiles[request.id] && <small>{documentFiles[request.id].name} · {formatFileSize(documentFiles[request.id].size)}</small>}
                </label>
              )}
            </section>
          )) : <p className="live-empty">No open information items were returned for this brief. Contact Reception if this looks incorrect.</p>}

          <label className="form-field">Your response
            <textarea
              rows={4}
              maxLength={2000}
              value={responseNote}
              onChange={(event) => setResponseNote(event.target.value)}
              placeholder="Answer the requested questions or add a note about the documents attached."
            />
          </label>
          <div className="form-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || openRequests.length === 0}>
              {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}
              Send back
            </button>
          </div>
        </form>
      )}

      {isImprovementRequest && (
        <form className="live-panel create-form" onSubmit={submit}>
          {refinementRequest ? (
            <section className="info-request open">
              <div className="info-request-head"><b>Requested improvements</b><span>Due {formatDate(refinementRequest.dueDate)}</span></div>
              <p>{refinementRequest.guidanceNote}</p>
              {refinementRequest.requestedChanges?.length > 0 && (
                <ul>{refinementRequest.requestedChanges.map((change) => <li key={change}>{change}</li>)}</ul>
              )}
              <small>Requested by {refinementRequest.requestedBy}</small>
            </section>
          ) : (
            <div className="brief-alert" role="alert">
              <CircleAlert size={16} /><span>The improvement request details are unavailable. Contact Innovation before sending a revision.</span>
            </div>
          )}

          <div className="form-grid">
            <div>
              <p className="form-section-title" style={{ marginBottom: 10 }}>BEFORE</p>
              <div className="case-fields">
                <div className="case-field"><span>Title</span><p>{snapshot?.title ?? submission.title}</p></div>
                <div className="case-field"><span>Purpose</span><p>{snapshot?.purpose ?? submission.purpose}</p></div>
                <div className="case-field"><span>Problem addressed</span><p>{snapshot?.problemAddressed ?? submission.problemAddressed}</p></div>
                <div className="case-field"><span>Expected result</span><p>{snapshot?.expectedResult ?? submission.expectedResult ?? '—'}</p></div>
              </div>
            </div>
            <div>
              <p className="form-section-title" style={{ marginBottom: 10 }}>REVISED VERSION <span>Edit as needed</span></p>
              <label className="form-field">Title<input required maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
              <label className="form-field">Purpose<textarea required maxLength={5000} rows={3} value={purpose} onChange={(event) => setPurpose(event.target.value)} /></label>
              <label className="form-field">Problem addressed<textarea required maxLength={5000} rows={3} value={problemAddressed} onChange={(event) => setProblemAddressed(event.target.value)} /></label>
              <label className="form-field">Expected result<textarea required maxLength={5000} rows={3} value={expectedResult} onChange={(event) => setExpectedResult(event.target.value)} /></label>
              {submission.category === 'student' && <>
                <label className="form-field">Student number<input value={studentNumber} onChange={(event) => setStudentNumber(event.target.value)} /></label>
                <label className="form-field">Programme<input value={programme} onChange={(event) => setProgramme(event.target.value)} /></label>
                <label className="form-field">Supervisor<input value={supervisor} onChange={(event) => setSupervisor(event.target.value)} /></label>
              </>}
              {submission.category === 'service_request' && <>
                <label className="form-field">Service requested<input value={serviceRequested} onChange={(event) => setServiceRequested(event.target.value)} /></label>
                <label className="form-field">Department<input value={department} onChange={(event) => setDepartment(event.target.value)} /></label>
                <label className="form-field">Preferred date and time<input type="datetime-local" value={preferredAt ? preferredAt.slice(0, 16) : ''} onChange={(event) => setPreferredAt(event.target.value)} /></label>
              </>}
            </div>
          </div>
          <label className="form-field">What did you change?
            <span className="field-note">Required · max 2,000 characters</span>
            <textarea
              rows={3}
              maxLength={2000}
              value={responseNote}
              onChange={(event) => setResponseNote(event.target.value)}
              placeholder="Explain how this revision addresses the requested improvements."
            />
          </label>
          <div className="form-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || !refinementRequest}>
              {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}
              Send back
            </button>
          </div>
        </form>
      )}

      {!isInformationRequest && !isImprovementRequest && (
        <div className="brief-alert" role="status">
          <CircleAlert size={16} /><span>This brief is no longer waiting for a response.</span>
        </div>
      )}
    </div>
  );
}
