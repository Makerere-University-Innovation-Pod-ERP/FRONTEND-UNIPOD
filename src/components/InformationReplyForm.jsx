import { useEffect, useRef, useState } from 'react';
import { CircleAlert, FileText, LoaderCircle, Paperclip, Send, X } from 'lucide-react';
import { ApiError, backendApi } from '@/services/backend-api';

export const MAX_REPLY_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'rtf', 'txt', 'csv', 'zip',
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'tif', 'tiff', 'svg', 'dxf', 'dwg', 'stl',
]);

function fileProblem(file) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (file.size === 0) return `“${file.name}” is empty.`;
  if (file.size > MAX_REPLY_FILE_BYTES) return `“${file.name}” is larger than 15 MB.`;
  if (!ALLOWED_EXTENSIONS.has(extension)) return `“${file.name}” is not a supported file type.`;
  return '';
}

/**
 * The submitter's answer to a "more information" request. Lists what reception
 * is still waiting for, lets the submitter attach one file per requested item
 * and add a note, then sends everything together. Without files it falls back
 * to the note-only reply.
 */
export function InformationReplyForm({ token, submissionId, onUnauthorized, onSent, className }) {
  const [items, setItems] = useState(null);
  const [files, setFiles] = useState({});
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const onUnauthorizedRef = useRef(onUnauthorized);

  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized;
  }, [onUnauthorized]);

  useEffect(() => {
    const controller = new AbortController();
    backendApi.caseFile(token, submissionId, controller.signal)
      .then((caseFile) => {
        const open = Array.isArray(caseFile?.openRequests) ? caseFile.openRequests : [];
        setItems(open.filter((item) => !item.status || item.status === 'OPEN'));
      })
      .catch((reason) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        if (reason instanceof ApiError && reason.status === 401) onUnauthorizedRef.current?.();
        // Without the list the submitter can still reply with a note.
        setItems([]);
      });
    return () => controller.abort();
  }, [token, submissionId]);

  function chooseFile(itemId, file) {
    if (!file) return;
    const problem = fileProblem(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setFiles((current) => ({ ...current, [itemId]: file }));
  }

  function removeFile(itemId) {
    setFiles((current) => {
      const next = { ...current };
      delete next[itemId];
      return next;
    });
  }

  async function submit(event) {
    event.preventDefault();
    const trimmed = note.trim();
    const chosen = Object.entries(files);
    if (!trimmed && chosen.length === 0) {
      setError('Attach the missing files or write a reply before sending.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      let updated;
      if (chosen.length === 0) {
        updated = await backendApi.replySubmission(token, submissionId, { note: trimmed });
      } else {
        const form = new FormData();
        if (trimmed) form.append('note', trimmed);
        chosen.forEach(([itemId, file]) => {
          form.append('documentItemIds', itemId);
          form.append('files', file);
        });
        updated = await backendApi.respondToInformationRequest(token, submissionId, form);
      }
      setNote('');
      setFiles({});
      onSent?.(updated);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized?.();
      setError(reason instanceof Error ? reason.message : 'Could not send your reply. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const attachedCount = Object.keys(files).length;

  return (
    <form className={['information-reply', className].filter(Boolean).join(' ')} onSubmit={submit}>
      {items === null && (
        <p className="live-note" role="status"><LoaderCircle size={14} className="spin" aria-hidden="true" /> Loading what was requested…</p>
      )}
      {items && items.length > 0 && (
        <div className="information-reply-items">
          <p className="form-section-title">Attach what was requested</p>
          <ul>
            {items.map((item) => {
              const file = files[item.id];
              return (
                <li key={item.id} className={file ? 'is-attached' : ''}>
                  <span className="information-reply-items__icon" aria-hidden="true"><FileText size={17} /></span>
                  <div className="information-reply-items__copy">
                    <b>{item.label}</b>
                    {(item.note || item.message) && <small>{item.note || item.message}</small>}
                    {file && <small className="information-reply-items__file">{file.name}</small>}
                  </div>
                  {file ? (
                    <button type="button" className="icon-button" onClick={() => removeFile(item.id)} aria-label={`Remove file for ${item.label}`}>
                      <X size={15} />
                    </button>
                  ) : (
                    <label className="btn btn-outline information-reply-items__pick">
                      <Paperclip size={14} aria-hidden="true" />Attach file
                      <input
                        type="file"
                        hidden
                        aria-label={`Attach file for ${item.label}`}
                        onChange={(event) => { chooseFile(item.id, event.target.files?.[0]); event.target.value = ''; }}
                      />
                    </label>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="field-note">One file per item. PDF, Office, image, CSV, ZIP or CAD files, up to 15 MB each.</p>
        </div>
      )}
      <label className="form-field">
        Your reply
        <span className="field-note">{attachedCount > 0 ? 'Optional · up to 2,000 characters' : 'Required if you attach nothing · up to 2,000 characters'}</span>
        <textarea
          rows={4}
          maxLength={2000}
          value={note}
          onChange={(event) => { setNote(event.target.value); setError(''); }}
          placeholder="Share the missing details or explain how you addressed the request."
        />
      </label>
      {error && <div className="api-error" role="alert"><CircleAlert size={15} />{error}</div>}
      <div className="submitter-information-reply-actions form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy || items === null}>
          {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}
          {busy ? 'Sending reply…' : 'Send reply to reception'}
        </button>
      </div>
    </form>
  );
}
