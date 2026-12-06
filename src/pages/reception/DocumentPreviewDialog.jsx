import { useEffect, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  CircleAlert, Download, ExternalLink, FileQuestion, FileText, ImageIcon, LoaderCircle, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import { ApiError, backendApi } from '@/services/backend-api';
import './DocumentPreviewDialog.css';

const TEXT_PREVIEW_LIMIT = 200_000;
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'];
const TEXT_EXTENSIONS = ['txt', 'csv', 'md', 'json', 'log', 'xml'];
const MIME_TYPES_BY_EXTENSION = {
  avif: 'image/avif',
  bmp: 'image/bmp',
  csv: 'text/csv',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  json: 'application/json',
  log: 'text/plain',
  md: 'text/markdown',
  pdf: 'application/pdf',
  png: 'image/png',
  svg: 'image/svg+xml',
  txt: 'text/plain',
  webp: 'image/webp',
  xml: 'application/xml',
};

function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(name ?? '');
  return match ? match[1].toLowerCase() : '';
}

function normalizedMimeType(value) {
  return (value ?? '').split(';', 1)[0].trim().toLowerCase();
}

function resolveMimeType(blob, document) {
  const responseType = normalizedMimeType(blob.type);
  if (responseType && responseType !== 'application/octet-stream') return responseType;

  const storedType = normalizedMimeType(document.contentType);
  if (storedType && storedType !== 'application/octet-stream') return storedType;

  const extension = extensionOf(document.originalFilename) || extensionOf(document.name);
  return MIME_TYPES_BY_EXTENSION[extension] || responseType || storedType;
}

/** Identifies common formats from their first bytes, for files stored without a type or extension. */
function sniffMimeType(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve('');
    reader.onload = () => {
      const head = String.fromCharCode(...new Uint8Array(reader.result));
      if (head.startsWith('%PDF')) resolve('application/pdf');
      else if (head.startsWith('GIF8')) resolve('image/gif');
      else if (head.startsWith('PNG')) resolve('image/png');
      else if (head.startsWith('ÿØÿ')) resolve('image/jpeg');
      else if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') resolve('image/webp');
      else resolve('');
    };
    reader.readAsArrayBuffer(blob.slice(0, 16));
  });
}

/** Decide how to render a file from its MIME type, falling back to the file name. */
function previewKind(mimeType, name) {
  const type = normalizedMimeType(mimeType);
  if (type && type !== 'application/octet-stream') {
    if (type === 'application/pdf') return 'pdf';
    if (type.startsWith('image/')) return 'image';
    if (type.startsWith('text/') || type === 'application/json') return 'text';
    return 'other';
  }

  const extension = extensionOf(name);
  if (extension === 'pdf') return 'pdf';
  if (IMAGE_EXTENSIONS.includes(extension)) return 'image';
  if (TEXT_EXTENSIONS.includes(extension)) return 'text';
  return 'other';
}

/** Reads up to `limit` characters of a text blob. */
async function readBlobText(blob, limit) {
  const text = typeof blob.text === 'function' ? await blob.text() : await new Response(blob).text();
  return text.slice(0, limit);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const KIND_LABELS = { pdf: 'PDF document', image: 'Image', text: 'Text file', other: 'File' };

/**
 * Preview of a brief's attached document for reception. Fetches the stored
 * file through the submission document endpoint and renders PDFs, images and
 * text inline; anything else gets a download card.
 */
export function DocumentPreviewDialog({ token, briefId, document, onClose, onUnauthorized }) {
  return (
    <DialogPrimitive.Root open={Boolean(document)} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="doc-preview-overlay" />
        <DialogPrimitive.Content className="doc-preview" aria-describedby={undefined}>
          {document && (
            // Keyed by document so each one starts fresh in the loading state.
            <PreviewBody
              key={document.id}
              token={token}
              briefId={briefId}
              document={document}
              onUnauthorized={onUnauthorized}
            />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function PreviewBody({ token, briefId, document, onUnauthorized }) {
  const [state, setState] = useState({ status: 'loading' });
  const [zoomed, setZoomed] = useState(false);
  const onUnauthorizedRef = useRef(onUnauthorized);

  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized;
  }, [onUnauthorized]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = null;

    backendApi.downloadDocument(token, briefId, document.id)
      .then(async (blob) => {
        if (cancelled) return;
        let mimeType = resolveMimeType(blob, document);
        if (!mimeType || mimeType === 'application/octet-stream') {
          mimeType = (await sniffMimeType(blob)) || mimeType;
          if (cancelled) return;
        }
        const previewBlob = mimeType && mimeType !== blob.type
          ? blob.slice(0, blob.size, mimeType)
          : blob;
        const fileName = document.originalFilename || document.name;
        const kind = previewKind(mimeType || blob.type, fileName);
        objectUrl = URL.createObjectURL(previewBlob);
        const text = kind === 'text' ? (await readBlobText(blob, TEXT_PREVIEW_LIMIT)) : null;
        if (cancelled) return;
        setState({
          status: 'ready',
          kind,
          url: objectUrl,
          size: blob.size,
          text,
          truncated: kind === 'text' && blob.size > TEXT_PREVIEW_LIMIT,
        });
      })
      .catch((reason) => {
        if (cancelled) return;
        if (reason instanceof ApiError && reason.status === 401) {
          onUnauthorizedRef.current?.();
          return;
        }
        setState({
          status: 'error',
          notFound: reason instanceof ApiError && reason.status === 404,
          message: reason instanceof Error ? reason.message : 'Could not load this document.',
        });
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [token, briefId, document]);

  const ready = state.status === 'ready';
  const KindIcon = ready && state.kind === 'image' ? ImageIcon : FileText;

  return (
    <>
      <header className="doc-preview-header">
        <span className="doc-preview-icon" aria-hidden="true"><KindIcon size={20} /></span>
        <div className="doc-preview-heading">
          <DialogPrimitive.Title className="doc-preview-title">{document?.name ?? 'Document'}</DialogPrimitive.Title>
          <p className="doc-preview-meta">
            <span className="doc-preview-badge">Attached</span>
            {ready && <span>{KIND_LABELS[state.kind]}</span>}
            {ready && state.size > 0 && <span>{formatBytes(state.size)}</span>}
          </p>
        </div>
        <div className="doc-preview-tools">
          {ready && state.kind === 'image' && (
            <button
              type="button"
              className="doc-preview-tool"
              onClick={() => setZoomed((value) => !value)}
              aria-label={zoomed ? 'Fit image to window' : 'Zoom in'}
              title={zoomed ? 'Fit to window' : 'Zoom in'}
            >
              {zoomed ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
            </button>
          )}
          {ready && state.kind !== 'other' && (
            <a className="doc-preview-tool" href={state.url} target="_blank" rel="noreferrer" aria-label="Open in a new tab" title="Open in a new tab">
              <ExternalLink size={16} />
            </a>
          )}
          {ready && (
            <a className="doc-preview-tool" href={state.url} download={document?.originalFilename || document?.name} aria-label={`Download ${document?.name ?? 'document'}`} title="Download">
              <Download size={16} />
            </a>
          )}
          <DialogPrimitive.Close className="doc-preview-tool doc-preview-close" aria-label="Close preview">
            <X size={17} />
          </DialogPrimitive.Close>
        </div>
      </header>

      <div className={`doc-preview-stage doc-preview-stage--${ready ? state.kind : state.status}`}>
        {state.status === 'loading' && (
          <div className="doc-preview-loading" role="status">
            <div className="doc-preview-sheet" aria-hidden="true">
              <span /><span /><span /><span /><span />
            </div>
            <p><LoaderCircle size={15} className="spin" aria-hidden="true" />Loading preview…</p>
          </div>
        )}

        {state.status === 'error' && (
          <div className="doc-preview-message">
            <span className="doc-preview-message-icon is-error" aria-hidden="true">
              {state.notFound ? <FileQuestion size={26} /> : <CircleAlert size={26} />}
            </span>
            <h3>{state.notFound ? 'No file stored for this document' : 'Preview unavailable'}</h3>
            <p>{state.notFound
              ? 'This document is listed on the brief, but no file has been uploaded for it yet.'
              : state.message}</p>
          </div>
        )}

        {ready && state.kind === 'pdf' && (
          <iframe className="doc-preview-frame" src={state.url} title={`Preview of ${document?.name}`} />
        )}

        {ready && state.kind === 'image' && (
          <button
            type="button"
            className={`doc-preview-image${zoomed ? ' is-zoomed' : ''}`}
            onClick={() => setZoomed((value) => !value)}
            aria-label={zoomed ? 'Fit image to window' : 'Zoom in'}
          >
            <img src={state.url} alt={document?.name ?? 'Document image'} />
          </button>
        )}

        {ready && state.kind === 'text' && (
          <div className="doc-preview-text">
            <pre>{state.text || '(This file is empty.)'}</pre>
            {state.truncated && <p className="doc-preview-truncated">Showing the first part of this file. Download it to see everything.</p>}
          </div>
        )}

        {ready && state.kind === 'other' && (
          <div className="doc-preview-message">
            <span className="doc-preview-message-icon" aria-hidden="true">
              <FileText size={26} />
              {extensionOf(document?.name) && <b>{extensionOf(document?.name)}</b>}
            </span>
            <h3>No inline preview for this file type</h3>
            <p>Download the file to open it in the right app.</p>
            <a className="btn btn-primary doc-preview-download" href={state.url} download={document?.originalFilename || document?.name}>
              <Download size={15} aria-hidden="true" />Download file
            </a>
          </div>
        )}
      </div>
    </>
  );
}
