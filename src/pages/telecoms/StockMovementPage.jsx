import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, LoaderCircle, Package, Save, X } from 'lucide-react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { evaluateMovement, isLowStock, movementDelta, MOVEMENT_TYPE_LABELS, MOVEMENT_TYPES } from '@/lib/telecoms';
import {
  useRecordTelecomsMovement,
  useTelecomsRequests,
  useTelecomsStock,
  useTelecomsStockMovements,
} from '@/hooks/useTelecoms';
import { ErrorBanner, Loading, PageHeading } from './shared';
import { MovementTable } from './StockListPage';
import { formatDateTime, useUnauthorizedRedirect } from './helpers';
import { CurvedSelect } from '@/components/CurvedSelect';

const ACTIVE_REQUEST_STATUSES = ['QUOTED', 'SCHEDULED', 'IN_PROGRESS'];

export function StockMovementPage({ token, onUnauthorized }) {
  const [searchParams] = useSearchParams();
  const stock = useTelecomsStock(token);
  const requests = useTelecomsRequests(token);
  const movements = useTelecomsStockMovements(token);
  const recordMutation = useRecordTelecomsMovement(token);

  useUnauthorizedRedirect(
    onUnauthorized,
    stock.error,
    requests.error,
    movements.error,
    recordMutation.error,
  );

  const initialType = Object.values(MOVEMENT_TYPES).includes(searchParams.get('type'))
    ? searchParams.get('type')
    : MOVEMENT_TYPES.RECEIVED;

  const [type, setType] = useState(initialType);
  const [itemId, setItemId] = useState(searchParams.get('item') ?? '');
  const [quantity, setQuantity] = useState('');
  const [requestId, setRequestId] = useState(searchParams.get('request') ?? '');
  const [note, setNote] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [selectedMovement, setSelectedMovement] = useState(null);

  const items = stock.data ?? [];
  const item = items.find((candidate) => candidate.id === itemId) ?? null;
  const activeRequests = (requests.data ?? []).filter((r) => ACTIVE_REQUEST_STATUSES.includes(r.status));
  const numericQuantity = quantity === '' ? Number.NaN : Number(quantity);
  const evaluation = evaluateMovement(item, { type, quantity: numericQuantity, note, requestId });

  const reset = () => {
    setQuantity('');
    setNote('');
  };

  const onSubmit = (event) => {
    event.preventDefault();
    setSavedNotice('');
    if (evaluation.error) return;
    recordMutation
      .mutateAsync({
        itemId,
        type,
        quantity: numericQuantity,
        requestId: type === MOVEMENT_TYPES.USED_ON_REQUEST ? requestId : null,
        note: note.trim(),
      })
      .then((res) => {
        setSavedNotice(`Stock updated: ${res.item.name} new balance is ${res.item.quantity} ${res.item.unit}.`);
        reset();
      })
      .catch(() => {});
  };

  return (
    <div className="live-page page-enter telecoms-stock-movement-page">
      <PageHeading
        eyebrow="TELECOMS · INVENTORY"
        title="Add or Use Stock"
        intro="Record incoming deliveries, parts issued for diagnostic requests, or inventory audit adjustments."
      >
        <Link className="btn btn-outline telecoms-stock-movement-page__back" to="/telecoms/stock">
          <ArrowLeft size={15} />Back to Stock List
        </Link>
      </PageHeading>
      <ErrorBanner error={stock.error || recordMutation.error} fallback="Could not record stock movement." />

      {savedNotice && <p className="tx-success telecoms-stock-movement-page__success">{savedNotice}</p>}

      {stock.isLoading ? (
        <Loading label="Loading stock items…" variant="table" />
      ) : (
        <form className="live-panel tx-form tx-narrow telecoms-stock-movement-page__form" onSubmit={onSubmit}>
          <div className="tx-segments telecoms-stock-movement-page__types" role="radiogroup" aria-label="Movement type">
            {Object.values(MOVEMENT_TYPES).map((val) => (
              <label key={val} className={`tx-segment ${type === val ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="movement-type"
                  value={val}
                  checked={type === val}
                  onChange={() => { setType(val); setSavedNotice(''); }}
                />
                <i aria-hidden="true" />
                {MOVEMENT_TYPE_LABELS[val]}
              </label>
            ))}
          </div>

          <div className="form-field">
            <label htmlFor="mov-item">Component Item *</label>
            <CurvedSelect
              id="mov-item"
              placeholder="Choose an item…"
              value={itemId}
              options={[
                { value: '', label: 'Choose an item…' },
                ...items.map((candidate) => ({
                  value: candidate.id,
                  label: `${candidate.name} (${candidate.quantity} ${candidate.unit} in stock)${isLowStock(candidate) ? ' [LOW STOCK]' : ''}`,
                })),
              ]}
              onChange={(e) => { setItemId(e.target.value); setSavedNotice(''); }}
            />
          </div>

          <div className="form-field">
            <label htmlFor="mov-qty">Quantity ({item?.unit || 'units'}) *</label>
            <input
              id="mov-qty"
              required
              type="number"
              step="any"
              min={type === MOVEMENT_TYPES.CORRECTION ? undefined : '0'}
              value={quantity}
              placeholder="e.g. 5"
              onChange={(e) => { setQuantity(e.target.value); setSavedNotice(''); }}
            />
          </div>

          {type === MOVEMENT_TYPES.USED_ON_REQUEST && (
            <div className="form-field">
              <label htmlFor="mov-req">Associated Telecoms Request *</label>
              <CurvedSelect
                id="mov-req"
                placeholder="Select an active request…"
                value={requestId}
                options={[
                  { value: '', label: 'Select an active request…' },
                  ...activeRequests.map((r) => ({
                    value: r.id,
                    label: `${r.code} — ${r.serviceWanted} (${r.customerName})`,
                  })),
                ]}
                onChange={(e) => setRequestId(e.target.value)}
              />
            </div>
          )}

          <div className="form-field telecoms-stock-movement-page__notes">
            <label htmlFor="mov-note">
              Notes {type === MOVEMENT_TYPES.CORRECTION && '(Required for audit correction) *'}
            </label>
            <textarea
              id="mov-note"
              rows={2}
              required={type === MOVEMENT_TYPES.CORRECTION}
              placeholder={
                type === MOVEMENT_TYPES.CORRECTION
                  ? 'Reason for recount discrepancy…'
                  : 'Supplier invoice number or usage detail…'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {item && !Number.isNaN(numericQuantity) && (
            <div className={`tx-inline-note ${evaluation.error ? 'tx-clash' : ''}`}>
              {evaluation.error ? (
                <span><b>Cannot commit:</b> {evaluation.error}</span>
              ) : (
                <span>
                  Resulting balance will be <b>{evaluation.balance} {item.unit}</b> of {item.name}.
                </span>
              )}
            </div>
          )}

          <div className="tx-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={Boolean(evaluation.error) || recordMutation.isPending || !itemId || quantity === ''}
            >
              {recordMutation.isPending ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />}
              Record Stock Movement
            </button>
          </div>
        </form>
      )}

      <section className="live-panel tx-table-panel telecoms-stock-movement-page__log" style={{ marginTop: 20 }}>
        <h3 className="tx-panel-title">Recent Stock Movement Log</h3>
        <MovementTable movements={movements.data ?? []} onView={setSelectedMovement} />
      </section>

      <DialogPrimitive.Root
        open={Boolean(selectedMovement)}
        onOpenChange={(open) => { if (!open) setSelectedMovement(null); }}
      >
        {selectedMovement && (
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="telecoms-stock-movement-dialog__overlay" />
            <DialogPrimitive.Content className="telecoms-stock-movement-dialog">
              <header className="telecoms-stock-movement-dialog__header">
                <span className="telecoms-stock-movement-dialog__icon"><Package size={19} /></span>
                <div>
                  <p className="telecoms-stock-movement-dialog__eyebrow">INVENTORY AUDIT</p>
                  <DialogPrimitive.Title className="telecoms-stock-movement-dialog__title">
                    Stock movement details
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="telecoms-stock-movement-dialog__description">
                    Complete record for {selectedMovement.itemName}.
                  </DialogPrimitive.Description>
                </div>
                <DialogPrimitive.Close
                  type="button"
                  className="telecoms-stock-movement-dialog__close"
                  aria-label="Close stock movement details"
                >
                  <X size={17} />
                </DialogPrimitive.Close>
              </header>

              <div className="telecoms-stock-movement-dialog__type">
                {MOVEMENT_TYPE_LABELS[selectedMovement.type] ?? selectedMovement.type}
              </div>

              <dl className="telecoms-stock-movement-dialog__facts">
                <div>
                  <dt>Component</dt>
                  <dd>{selectedMovement.itemName}</dd>
                </div>
                <div>
                  <dt>Quantity change</dt>
                  <dd className={movementDelta(selectedMovement.type, selectedMovement.quantity) > 0 ? 'is-positive' : 'is-negative'}>
                    {movementDelta(selectedMovement.type, selectedMovement.quantity) > 0 ? '+' : ''}
                    {movementDelta(selectedMovement.type, selectedMovement.quantity)}
                  </dd>
                </div>
                <div>
                  <dt>Balance after movement</dt>
                  <dd>{selectedMovement.balance}</dd>
                </div>
                <div>
                  <dt>Recorded by</dt>
                  <dd>{selectedMovement.by || '—'}</dd>
                </div>
                <div>
                  <dt>Recorded at</dt>
                  <dd>{formatDateTime(selectedMovement.at)}</dd>
                </div>
                <div>
                  <dt>Related request</dt>
                  <dd>{selectedMovement.requestId || '—'}</dd>
                </div>
              </dl>

              <div className="telecoms-stock-movement-dialog__note">
                <span>Notes / reference</span>
                <p>{selectedMovement.note || 'No notes were recorded for this movement.'}</p>
              </div>

              <footer className="telecoms-stock-movement-dialog__footer">
                <span>Movement ID · {selectedMovement.id}</span>
                <DialogPrimitive.Close type="button" className="btn btn-outline telecoms-stock-movement-dialog__dismiss">
                  Close details
                </DialogPrimitive.Close>
              </footer>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        )}
      </DialogPrimitive.Root>
    </div>
  );
}
