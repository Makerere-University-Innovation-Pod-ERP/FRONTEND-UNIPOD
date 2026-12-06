import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, ListChecks, LoaderCircle, Pencil, Plus, X } from 'lucide-react';
import { isLowStock, MOVEMENT_TYPE_LABELS, movementDelta } from '@/lib/telecoms';
import {
  useRegisterTelecomsStockItem,
  useTelecomsStock,
  useTelecomsStockMovements,
  useUpdateTelecomsStockMinimum,
} from '@/hooks/useTelecoms';
import { ErrorBanner, Loading, PageHeading, StatusDot } from './shared';
import { formatDateTime, useUnauthorizedRedirect } from './helpers';

const EMPTY_STOCK_FORM = {
  name: '',
  unit: 'pcs',
  quantity: '0',
  minimum: '5',
  location: '',
  sku: '',
};

export function StockListPage({ token, onUnauthorized }) {
  const stock = useTelecomsStock(token);
  const movements = useTelecomsStockMovements(token);
  const registerStockItem = useRegisterTelecomsStockItem(token);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_STOCK_FORM);
  const [notice, setNotice] = useState('');
  useUnauthorizedRedirect(onUnauthorized, stock.error, movements.error, registerStockItem.error);

  const items = stock.data ?? [];
  const lowCount = items.filter(isLowStock).length;

  const onAddStockItem = async (event) => {
    event.preventDefault();
    if (!addForm.name.trim() || !addForm.unit.trim()) return;
    const body = {
      name: addForm.name.trim(),
      unit: addForm.unit.trim(),
      quantity: Math.max(0, Number(addForm.quantity) || 0),
      minimum: Math.max(0, Number(addForm.minimum) || 0),
      ...(addForm.location.trim() ? { location: addForm.location.trim() } : {}),
      ...(addForm.sku.trim() ? { sku: addForm.sku.trim() } : {}),
    };
    try {
      const created = await registerStockItem.mutateAsync(body);
      setNotice(`Registered stock item "${created.name}" (${created.quantity} ${created.unit}).`);
      setAddForm(EMPTY_STOCK_FORM);
      setShowAddForm(false);
    } catch {
      // Error rendered below
    }
  };

  return (
    <div className="live-page page-enter">
      <PageHeading
        eyebrow="TELECOMS · INVENTORY (TL9)"
        title="Telecoms Parts & Supplies"
        intro="RF connectors, coaxial cables, microcontrollers, capacitors, soldering flux and test leads."
      >
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            {showAddForm ? <X size={15} /> : <Plus size={15} />}
            {showAddForm ? 'Close' : 'Register Stock Item'}
          </button>
          <Link className="btn btn-primary" to="/telecoms/stock/movements">
            <Plus size={15} />Add or use stock
          </Link>
        </div>
      </PageHeading>

      <ErrorBanner error={stock.error || registerStockItem.error} fallback="Could not complete telecoms stock action." />

      {notice && <p className="tx-success">{notice}</p>}

      {showAddForm && (
        <section className="live-panel" style={{ marginBottom: 18 }}>
          <h3 className="tx-panel-title">Register New Stock Item</h3>
          <form className="tx-form" onSubmit={onAddStockItem}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
              <div className="form-field">
                <label htmlFor="tl-stk-name">Item Name *</label>
                <input
                  id="tl-stk-name"
                  type="text"
                  required
                  placeholder="e.g. SMA Female Bulkhead Connector"
                  value={addForm.name}
                  onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tl-stk-unit">Unit *</label>
                <input
                  id="tl-stk-unit"
                  type="text"
                  required
                  placeholder="e.g. pcs, meters, reels"
                  value={addForm.unit}
                  onChange={(e) => setAddForm((p) => ({ ...p, unit: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tl-stk-qty">Opening Quantity</label>
                <input
                  id="tl-stk-qty"
                  type="number"
                  min="0"
                  value={addForm.quantity}
                  onChange={(e) => setAddForm((p) => ({ ...p, quantity: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tl-stk-min">Minimum Threshold</label>
                <input
                  id="tl-stk-min"
                  type="number"
                  min="0"
                  value={addForm.minimum}
                  onChange={(e) => setAddForm((p) => ({ ...p, minimum: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tl-stk-loc">Storage Location</label>
                <input
                  id="tl-stk-loc"
                  type="text"
                  placeholder="e.g. Cabinet B-04"
                  value={addForm.location}
                  onChange={(e) => setAddForm((p) => ({ ...p, location: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tl-stk-sku">SKU (Optional)</label>
                <input
                  id="tl-stk-sku"
                  type="text"
                  placeholder="e.g. TL-SMA-F-50"
                  value={addForm.sku}
                  onChange={(e) => setAddForm((p) => ({ ...p, sku: e.target.value }))}
                />
              </div>
            </div>
            <div className="tx-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={registerStockItem.isPending || !addForm.name.trim() || !addForm.unit.trim()}
              >
                {registerStockItem.isPending ? <LoaderCircle className="spin" size={14} /> : <Plus size={14} />}
                Save Stock Item
              </button>
              <button type="button" className="btn" onClick={() => setShowAddForm(false)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {stock.isLoading ? (
        <Loading label="Loading stock items…" />
      ) : (
        <>
          <section className="tx-metrics" aria-label="Stock summary">
            <article className="live-metric">
              <p>Components Tracked <ListChecks size={14} /></p>
              <strong>{items.length}</strong>
            </article>
            <article className={`live-metric ${lowCount ? 'tx-metric-alert' : ''}`}>
              <p>Low Stock Alert <AlertTriangle size={14} /></p>
              <strong>{lowCount}</strong>
              <small>Below configured threshold</small>
            </article>
            <article className="live-metric">
              <p>Recent Movements <Activity size={14} /></p>
              <strong>{(movements.data ?? []).length}</strong>
            </article>
          </section>

          <section className="live-panel tx-table-panel">
            <div className="live-table-wrap">
              <table className="live-table">
                <thead>
                  <tr>
                    <th>Component Name</th>
                    <th>In Stock</th>
                    <th>Minimum</th>
                    <th>Storage Location</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td><b style={{ fontSize: '14.5px', color: '#0f172a' }}>{item.name}</b></td>
                      <td className="tx-mono">
                        <b style={{ fontSize: '14px', color: '#0f172a' }}>{item.quantity}</b>{' '}
                        <span style={{ color: '#475569', fontSize: '13px' }}>{item.unit}</span>
                      </td>
                      <td>
                        <MinimumCell token={token} item={item} onUnauthorized={onUnauthorized} />
                      </td>
                      <td style={{ fontSize: '13.5px', color: '#334155' }}>{item.location}</td>
                      <td>
                        {isLowStock(item) ? (
                          <StatusDot tone="danger">Low Stock</StatusDot>
                        ) : (
                          <StatusDot tone="positive">Sufficient</StatusDot>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <section className="live-panel tx-table-panel">
        <div className="live-panel-heading">
          <div>
            <p className="eyebrow">AUDIT TRAIL</p>
            <h2>Stock movement log</h2>
          </div>
        </div>
        <ErrorBanner error={movements.error} fallback="Could not load stock movements." />
        {movements.isLoading ? (
          <Loading label="Loading movements…" />
        ) : (
          <MovementTable movements={movements.data ?? []} />
        )}
      </section>
    </div>
  );
}

function MinimumCell({ token, item, onUnauthorized }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(item.minimum));
  const update = useUpdateTelecomsStockMinimum(token, item.id);
  useUnauthorizedRedirect(onUnauthorized, update.error);

  if (!editing) {
    return (
      <span className="tx-min">
        <span className="tx-mono">{item.minimum}</span>
        <button
          type="button"
          className="icon-button tx-icon-sm"
          aria-label={`Change minimum for ${item.name}`}
          onClick={() => { setValue(String(item.minimum)); setEditing(true); }}
        >
          <Pencil size={12} />
        </button>
      </span>
    );
  }

  return (
    <form
      className="tx-min-form"
      onSubmit={(e) => {
        e.preventDefault();
        update.mutateAsync(Number(value)).then(() => setEditing(false)).catch(() => {});
      }}
    >
      <input
        aria-label={`Minimum for ${item.name}`}
        type="number"
        min="0"
        required
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoFocus
      />
      <button type="submit" className="btn btn-primary" disabled={update.isPending}>
        {update.isPending ? <LoaderCircle size={12} className="spin" /> : 'Save'}
      </button>
      <button type="button" className="btn" onClick={() => setEditing(false)}>Cancel</button>
    </form>
  );
}

export function MovementTable({ movements }) {
  if (movements.length === 0) return <p className="live-empty">No movements recorded yet.</p>;

  return (
    <div className="live-table-wrap">
      <table className="live-table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Item</th>
            <th>Type</th>
            <th>Change</th>
            <th>Balance</th>
            <th>Recorded By</th>
            <th>Notes / Ref</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((mov) => {
            const delta = movementDelta(mov.type, mov.quantity);
            const positive = delta > 0;
            return (
              <tr key={mov.id}>
                <td style={{ fontSize: '12.5px', color: '#334155', whiteSpace: 'nowrap' }}>{formatDateTime(mov.at)}</td>
                <td><b style={{ fontSize: '14px', color: '#0f172a' }}>{mov.itemName}</b></td>
                <td><StatusDot tone="neutral">{MOVEMENT_TYPE_LABELS[mov.type] ?? mov.type}</StatusDot></td>
                <td className={`tx-mono ${positive ? 'tx-positive' : 'tx-negative'}`}>
                  <b>{positive ? `+${delta}` : delta}</b>
                </td>
                <td className="tx-mono"><b>{mov.balance}</b></td>
                <td style={{ fontSize: '13px', color: '#1e293b' }}>{mov.by}</td>
                <td style={{ fontSize: '13px', color: '#475569' }}>
                  {mov.requestId && <span className="tx-mono" style={{ marginRight: 6, color: '#176b52' }}>{mov.requestId}</span>}
                  {mov.note || '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
