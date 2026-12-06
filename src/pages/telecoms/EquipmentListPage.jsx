import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, CheckCircle2, LoaderCircle, Plus, TriangleAlert, X } from 'lucide-react';
import {
  useMarkTelecomsEquipmentWorking,
  useRegisterTelecomsEquipment,
  useReportTelecomsFault,
  useTelecomsEquipment,
} from '@/hooks/useTelecoms';
import { EquipmentStateBadge, ErrorBanner, Loading, PageHeading } from './shared';
import { useUnauthorizedRedirect } from './helpers';

const EMPTY_EQUIPMENT_FORM = {
  name: '',
  assetTag: '',
  totalQuantity: '1',
  location: '',
  note: '',
};

export function EquipmentListPage({ token, onUnauthorized }) {
  const equipmentQuery = useTelecomsEquipment(token);
  const registerEquipment = useRegisterTelecomsEquipment(token);
  const markWorking = useMarkTelecomsEquipmentWorking(token);
  const reportFault = useReportTelecomsFault(token);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_EQUIPMENT_FORM);
  const [selectedEqId, setSelectedEqId] = useState(null);
  const [faultDescription, setFaultDescription] = useState('');
  const [faultNotice, setFaultNotice] = useState('');
  useUnauthorizedRedirect(
    onUnauthorized,
    equipmentQuery.error,
    registerEquipment.error,
    markWorking.error,
    reportFault.error,
  );

  const items = equipmentQuery.data ?? [];
  const selectedItem = items.find((candidate) => candidate.id === selectedEqId);

  const onAddEquipment = async (e) => {
    e.preventDefault();
    if (!addForm.name.trim() || !addForm.assetTag.trim()) return;
    const totalQuantity = Math.max(1, Number(addForm.totalQuantity) || 1);
    const body = {
      name: addForm.name.trim(),
      assetTag: addForm.assetTag.trim(),
      totalQuantity,
      availableQuantity: totalQuantity,
      ...(addForm.location.trim() ? { location: addForm.location.trim() } : {}),
      ...(addForm.note.trim() ? { note: addForm.note.trim() } : {}),
    };
    try {
      const created = await registerEquipment.mutateAsync(body);
      setFaultNotice(`Equipment "${created.name}" (${created.assetTag}) registered.`);
      setAddForm(EMPTY_EQUIPMENT_FORM);
      setShowAddForm(false);
    } catch {
      // Error handled below
    }
  };

  const onMarkWorking = async (eq) => {
    setFaultNotice('');
    try {
      await markWorking.mutateAsync(eq.id);
      setFaultNotice(`${eq.name} (${eq.assetTag}) marked working and returned to Available.`);
    } catch {
      // Error handled below
    }
  };

  const onSubmitFault = async (e) => {
    e.preventDefault();
    if (!selectedEqId || !faultDescription.trim()) return;
    try {
      await reportFault.mutateAsync({
        equipmentId: selectedEqId,
        description: faultDescription.trim(),
      });
      setFaultNotice(`Fault reported for ${selectedItem?.name}. Equipment flagged and managers notified.`);
      setSelectedEqId(null);
      setFaultDescription('');
    } catch {
      // Error handled below
    }
  };

  return (
    <div className="live-page page-enter">
      <PageHeading
        eyebrow="TELECOMS · WORKFLOW 6.3"
        title="Telecoms Equipment Register"
        intro="Catalog of RF test benches, signal generators, spectrum analyzers, oscilloscopes and soldering rework stations."
      >
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            {showAddForm ? <X size={15} /> : <Plus size={15} />}
            {showAddForm ? 'Close' : 'Add Equipment'}
          </button>
          <Link className="btn btn-primary" to="/telecoms/equipment/lending">
            <ArrowLeftRight size={15} />Equipment Lending Desk
          </Link>
        </div>
      </PageHeading>

      <ErrorBanner
        error={equipmentQuery.error || registerEquipment.error || markWorking.error || reportFault.error}
        fallback="Could not complete equipment action."
      />

      {faultNotice && <p className="tx-success">{faultNotice}</p>}

      {showAddForm && (
        <section className="live-panel" style={{ marginBottom: 18 }}>
          <h3 className="tx-panel-title">Register Telecoms Equipment</h3>
          <form className="tx-form" onSubmit={onAddEquipment}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
              <div className="form-field">
                <label htmlFor="tl-eq-name">Equipment Name *</label>
                <input
                  id="tl-eq-name"
                  type="text"
                  required
                  placeholder="e.g. Keysight Vector Network Analyzer"
                  value={addForm.name}
                  onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tl-eq-tag">Asset Tag *</label>
                <input
                  id="tl-eq-tag"
                  type="text"
                  required
                  placeholder="e.g. TL-EQ-010"
                  value={addForm.assetTag}
                  onChange={(e) => setAddForm((p) => ({ ...p, assetTag: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tl-eq-qty">Total Units *</label>
                <input
                  id="tl-eq-qty"
                  type="number"
                  min="1"
                  required
                  value={addForm.totalQuantity}
                  onChange={(e) => setAddForm((p) => ({ ...p, totalQuantity: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tl-eq-loc">Bench / Location</label>
                <input
                  id="tl-eq-loc"
                  type="text"
                  placeholder="e.g. RF Bench B"
                  value={addForm.location}
                  onChange={(e) => setAddForm((p) => ({ ...p, location: e.target.value }))}
                />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="tl-eq-note">Calibration / Service Note</label>
              <input
                id="tl-eq-note"
                type="text"
                placeholder="Optional calibration status or included probes"
                value={addForm.note}
                onChange={(e) => setAddForm((p) => ({ ...p, note: e.target.value }))}
              />
            </div>
            <div className="tx-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={registerEquipment.isPending || !addForm.name.trim() || !addForm.assetTag.trim()}
              >
                {registerEquipment.isPending ? <LoaderCircle className="spin" size={14} /> : <Plus size={14} />}
                Save Equipment
              </button>
              <button type="button" className="btn" onClick={() => setShowAddForm(false)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {equipmentQuery.isLoading ? (
        <Loading label="Loading equipment list…" />
      ) : (
        <div className="live-table-wrap">
          <table className="live-table">
            <thead>
              <tr>
                <th>Asset Tag</th>
                <th>Equipment Name</th>
                <th>Available / Total</th>
                <th>State</th>
                <th>Location</th>
                <th>Notes / Service Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((eq) => (
                <tr key={eq.id}>
                  <td className="tx-mono"><b style={{ fontSize: '13px', color: '#0f172a' }}>{eq.assetTag}</b></td>
                  <td><b style={{ fontSize: '14.5px', color: '#0f172a' }}>{eq.name}</b></td>
                  <td>
                    <b style={{ fontSize: '14px', color: '#0f172a' }}>{eq.availableQuantity}</b> <span style={{ color: '#475569', fontSize: '13px' }}>of {eq.totalQuantity} units</span>
                  </td>
                  <td><EquipmentStateBadge state={eq.state} /></td>
                  <td style={{ fontSize: '13.5px', color: '#334155' }}>{eq.location}</td>
                  <td style={{ fontSize: '13px', color: '#475569', maxWidth: '280px', whiteSpace: 'normal' }}>{eq.note || '—'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      {(eq.state === 'FAULTY' || eq.state === 'UNDER_MAINTENANCE') && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          style={{ fontSize: '12.5px', fontWeight: 600, padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#176b52', borderColor: '#176b52' }}
                          disabled={markWorking.isPending}
                          onClick={() => onMarkWorking(eq)}
                        >
                          <CheckCircle2 size={14} />Mark Working
                        </button>
                      )}
                      {eq.state !== 'FAULTY' ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          style={{ fontSize: '12.5px', fontWeight: 600, padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          onClick={() => { setSelectedEqId(eq.id); setFaultDescription(''); }}
                        >
                          <TriangleAlert size={14} style={{ color: '#b91c1c' }} />Report Fault
                        </button>
                      ) : (
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#991b1b', background: '#fee2e2', padding: '3px 8px', borderRadius: '4px' }}>
                          Fault Flagged
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedItem && (
        <div className="live-panel" style={{ marginTop: 20 }}>
          <h3 className="tx-panel-title">Report Fault: {selectedItem.name} ({selectedItem.assetTag})</h3>
          <p className="tx-inline-note">
            Per Rule 12, reporting a fault immediately alerts Pod managers and blocks conflicting bookings until repaired.
          </p>
          <form className="tx-form" onSubmit={onSubmitFault}>
            <div className="form-field">
              <label htmlFor="tl-fault-desc">Issue Description *</label>
              <textarea
                id="tl-fault-desc"
                required
                rows={3}
                placeholder="Describe the failure, damage, error code or calibration issue…"
                value={faultDescription}
                onChange={(e) => setFaultDescription(e.target.value)}
              />
            </div>
            <div className="tx-actions">
              <button className="btn btn-primary" type="submit" disabled={reportFault.isPending || !faultDescription.trim()}>
                {reportFault.isPending ? <LoaderCircle className="spin" size={14} /> : <TriangleAlert size={14} />}
                Submit Fault Report
              </button>
              <button type="button" className="btn" onClick={() => setSelectedEqId(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
