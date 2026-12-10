import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, CircleAlert, ClipboardList, LoaderCircle, MessageSquare, Pencil, Send } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, backendApi } from '@/services/backend-api';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { InformationReplyForm } from '@/components/InformationReplyForm';
import './RespondToRequestPage.css';

export function RespondToRequestPage({ token, onUnauthorized }) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [loadedCase, setLoadedCase] = useState(null);
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [problemAddressed, setProblemAddressed] = useState('');
  const [responseNote, setResponseNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (signal) => {
    try {
      const current = await backendApi.caseFile(token, id, signal);
      const requestView = current.submission.stage === 'IMPROVEMENT_REQUESTED'
        ? await backendApi.myImprovement(token, id, signal)
        : null;
      setLoadedCase({ id, caseFile: current, improvement: requestView, error: '' });
      setTitle(current.submission.title);
      setPurpose(current.submission.purpose);
      setProblemAddressed(current.submission.problemAddressed);
    } catch (thrown) {
      if (thrown instanceof ApiError && thrown.status === 401) onUnauthorized();
      if (!(thrown instanceof DOMException && thrown.name === 'AbortError')) {
        setLoadedCase({
          id,
          caseFile: null,
          improvement: null,
          error: thrown instanceof Error ? thrown.message : 'Could not load this case.',
        });
      }
    }
  }, [token, id, onUnauthorized]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const currentLoad = loadedCase?.id === id ? loadedCase : null;
  const caseFile = currentLoad?.caseFile ?? null;
  const improvement = currentLoad?.improvement ?? null;
  const awaitingInformation = caseFile?.submission.stage === 'AWAITING_INFORMATION';
  const error = actionError?.id === id
    ? actionError.message
    : currentLoad?.error ?? '';
  const loading = currentLoad === null;

  async function submit(event) {
    event.preventDefault();
    if (!responseNote.trim()) {
      setNoteError('Describe what you changed before submitting your response.');
      return;
    }
    setNoteError('');
    setBusy(true);
    setActionError(null);
    try {
      await backendApi.submitImprovedVersion(token, id, {
        title: title.trim(),
        purpose: purpose.trim(),
        problemAddressed: problemAddressed.trim(),
        note: responseNote.trim(),
      });
      navigate(`/submissions/${id}`);
    } catch (thrown) {
      if (thrown instanceof ApiError && thrown.status === 401) onUnauthorized();
      setActionError({
        id,
        message: thrown instanceof Error ? thrown.message : 'Could not submit your response.',
      });
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="live-page"><LoadingSkeleton label="Loading case…" variant="detail" /></div>;
  if (!caseFile) {
    return (
      <div className="live-page">
        <Link to={`/submissions/${id}`} className="back-link"><ArrowLeft size={15} />Back to my brief</Link>
        {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      </div>
    );
  }

  const snapshot = caseFile.submission.previousVersionSnapshot;

  return (
    <div className="live-page page-enter respond-page">
      <Link to={`/submissions/${id}`} className="back-link"><ArrowLeft size={15} />Back to my brief</Link>
      <header className="respond-hero">
        <span className="respond-hero__icon" aria-hidden="true">
          {awaitingInformation ? <MessageSquare size={26} /> : <Pencil size={26} />}
        </span>
        <div>
          <p className="eyebrow">{awaitingInformation ? 'INFORMATION REQUEST' : 'IMPROVEMENT REQUEST'}</p>
          <h1>{awaitingInformation ? 'Send the missing information.' : 'Update your brief.'}</h1>
          <p>{awaitingInformation
            ? 'Reply to the receiving team so your brief can continue through review.'
            : 'Make the requested changes, then submit — this returns your brief to review.'}</p>
        </div>
      </header>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      {awaitingInformation ? (
        <>
          <section className="respond-card respond-card--request" aria-label="What was requested">
            <p className="respond-card__label"><ClipboardList size={14} aria-hidden="true" />WHAT WAS REQUESTED</p>
            <p className="respond-card__text">
              {caseFile.submission.informationRequestedNote
                || 'The receiving team has asked for additional information or a missing document.'}
            </p>
          </section>
          <section className="respond-card" aria-label="Reply to reception">
            <h2 className="respond-card__heading">Your reply</h2>
            <InformationReplyForm
              token={token}
              submissionId={id}
              onUnauthorized={onUnauthorized}
              onSent={() => navigate(`/submissions/${id}`)}
            />
          </section>
        </>
      ) : (
        <form onSubmit={submit}>
          {improvement?.openRequest ? (
            <section className="respond-card respond-card--request" aria-label="What was requested">
              <p className="respond-card__label"><ClipboardList size={14} aria-hidden="true" />WHAT WAS REQUESTED</p>
              <p className="respond-card__text">{improvement.openRequest.guidanceNote ?? 'See the changes below.'}</p>
              <div className="respond-meta">
                <span><CalendarDays size={13} aria-hidden="true" />Due: {improvement.openRequest.dueDate ?? 'No deadline set'}</span>
              </div>
              {improvement.openRequest.requestedChanges?.length ? (
                <ul className="respond-changes">
                  {improvement.openRequest.requestedChanges.map((change) => (
                    <li key={change.position}>{change.text}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : (
            <p className="live-note" role="note">
              No improvement request is open on this brief right now.
            </p>
          )}
          <div className="respond-compare">
            <div className="respond-compare__col" role="group" aria-label="Before">
              <p className="respond-compare__tag">BEFORE</p>
              <div className="respond-field-read"><span>Title</span><p>{snapshot?.title ?? caseFile.submission.title}</p></div>
              <div className="respond-field-read"><span>Purpose</span><p>{snapshot?.purpose ?? caseFile.submission.purpose}</p></div>
              <div className="respond-field-read"><span>Problem addressed</span><p>{snapshot?.problemAddressed ?? caseFile.submission.problemAddressed}</p></div>
            </div>
            <div className="respond-compare__col respond-compare__col--after" role="group" aria-label="After">
              <p className="respond-compare__tag">AFTER <small>Edit as needed</small></p>
              <label className="form-field">Title<input required maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
              <label className="form-field">Purpose<textarea required maxLength={5000} rows={4} value={purpose} onChange={(event) => setPurpose(event.target.value)} /></label>
              <label className="form-field">Problem addressed<textarea required maxLength={5000} rows={4} value={problemAddressed} onChange={(event) => setProblemAddressed(event.target.value)} /></label>
            </div>
          </div>
          <section className="respond-card" aria-label="Your response">
            <label className="form-field">What did you change? <span className="field-note">Required</span>
              <textarea
                rows={3}
                maxLength={2000}
                value={responseNote}
                onChange={(event) => { setResponseNote(event.target.value); setNoteError(''); }}
                placeholder="Summarize how you addressed the reviewer's request"
              />
            </label>
            {noteError && <p className="api-error" role="alert">{noteError}</p>}
            <div className="form-actions">
              <button className="btn btn-primary" type="submit" disabled={busy || !improvement?.openRequest}>
                {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}
                Submit response
              </button>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}
