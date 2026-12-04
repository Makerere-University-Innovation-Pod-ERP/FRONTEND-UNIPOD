import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, TriangleAlert, Wrench } from 'lucide-react';
import {
  useEquipmentFaultHistory,
  useEquipmentList,
  useUpdateEquipmentRepair,
} from '@/hooks/useEquipment';
import { EquipmentStateBadge, ErrorBanner, Loading, StatusDot } from './shared';

const REPAIR_MANAGER_ROLES = [
  'ROLE_ADMINISTRATOR',
  'ROLE_DEPARTMENT_COORDINATOR',
  'ROLE_MULTIMEDIA_OFFICER',
];

function formatDate(value) {
  return value
    ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : '—';
}

function toLocalDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function RepairReport({ report, equipmentId, canManage, onUpdate, pending }) {
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const status = data.get('status');
    const assignedTo = String(data.get('assignedTo') ?? '').trim();
    const dueAt = String(data.get('repairDueAt') ?? '');
    const cost = String(data.get('repairCostUgx') ?? '');
    const resolutionNote = String(data.get('resolutionNote') ?? '').trim();
    const body = {
      status,
      ...(assignedTo ? { assignedTo } : {}),
      ...(dueAt ? { repairDueAt: new Date(dueAt).toISOString() } : {}),
      ...(cost ? { repairCostUgx: Number(cost) } : {}),
      ...(resolutionNote ? { resolutionNote } : {}),
    };
    await onUpdate({ faultId: report.id, equipmentId, body });
  }

  return (
    <article className="live-panel" aria-label={`Fault reported ${formatDate(report.reportedAt)}`}>
      <div className="live-page-heading">
        <div>
          <h3 className="tx-panel-title">{report.repairStatus.replaceAll('_', ' ')}</h3>
          <p>{report.description}</p>
        </div>
        {report.slaBreached && <StatusDot tone="danger">Past target date</StatusDot>}
      </div>
      <dl className="form-grid">
        <div><dt>Reported</dt><dd>{formatDate(report.reportedAt)}</dd></div>
        <div><dt>Reported by</dt><dd>{report.reportedBy}</dd></div>
        <div><dt>Assigned to</dt><dd>{report.assignedTo || 'Unassigned'}</dd></div>
        <div><dt>Target date</dt><dd>{formatDate(report.repairDueAt)}</dd></div>
        <div><dt>Repair cost</dt><dd>{report.repairCostUgx == null ? 'Not recorded' : `UGX ${report.repairCostUgx.toLocaleString('en-US')}`}</dd></div>
        {report.resolvedAt && <div><dt>Resolved</dt><dd>{formatDate(report.resolvedAt)}</dd></div>}
      </dl>
      {report.resolutionNote && <p><b>Resolution:</b> {report.resolutionNote}</p>}

      {canManage && report.repairStatus !== 'RESOLVED' && (
        <form className="tx-form" onSubmit={submit} key={`${report.id}-${report.repairStatus}`}>
          <div className="form-grid">
            <label className="form-field">Repair status
              <select name="status" defaultValue={report.repairStatus}>
                <option value="OPEN">Open</option>
                <option value="IN_REPAIR">In repair</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </label>
            <label className="form-field">Assigned technician
              <input name="assignedTo" maxLength={254} defaultValue={report.assignedTo ?? ''} />
            </label>
            <label className="form-field">Target date
              <input name="repairDueAt" type="datetime-local" defaultValue={toLocalDateTime(report.repairDueAt)} />
            </label>
            <label className="form-field">Repair cost (UGX)
              <input name="repairCostUgx" type="number" min="0" step="1" defaultValue={report.repairCostUgx ?? ''} />
            </label>
            <label className="form-field">Resolution note
              <textarea name="resolutionNote" rows={2} maxLength={2000} defaultValue={report.resolutionNote ?? ''} />
            </label>
          </div>
          <p className="field-note">A technician is required to start a repair; add a resolution note before closing it.</p>
          <div className="tx-actions">
            <button type="submit" className="btn btn-primary" disabled={pending}>
              <Wrench size={14} />Update repair
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

export function EquipmentListPage({ token, roles = [] }) {
  const [searchParams] = useSearchParams();
  const linkedEquipmentId = searchParams.get('equipment');
  const [selectedEquipmentId, setSelectedEquipmentId] = useState(null);
  const [repairFailure, setRepairFailure] = useState(null);
  const equipmentQuery = useEquipmentList(token);
  const faultHistoryQuery = useEquipmentFaultHistory(token, selectedEquipmentId);
  const updateRepair = useUpdateEquipmentRepair(token);
  const items = equipmentQuery.data ?? [];
  const canManageRepairs = roles.some((role) => REPAIR_MANAGER_ROLES.includes(role));

  async function updateRepairRecord(variables) {
    setRepairFailure(null);
    try {
      await updateRepair.mutateAsync(variables);
      return true;
    } catch (reason) {
      setRepairFailure(reason);
      return false;
    }
  }

  return (
    <div className="live-page page-enter">
      <div className="live-page-heading">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>Equipment Register</h1>
          <p>Cameras, audio, lighting and support gear available for Multimedia bookings.</p>
        </div>
        <div className="heading-actions">
          <Link className="btn btn-primary" to="/multimedia/equipment/lending">
            <ArrowLeftRight size={15} />Take equipment out
          </Link>
        </div>
      </div>

      <ErrorBanner
        error={equipmentQuery.error || faultHistoryQuery.error || repairFailure || updateRepair.error}
        fallback="Could not load or update equipment."
      />

      {equipmentQuery.isLoading ? (
        <Loading label="Loading equipment…" variant="table" />
      ) : (
        <section className="live-panel tx-table-panel">
          <div className="live-table-wrap">
            <table className="live-table">
              <thead>
                <tr>
                  <th>ASSET TAG</th>
                  <th>EQUIPMENT</th>
                  <th>AVAILABLE / TOTAL</th>
                  <th>STATE</th>
                  <th>LOCATION</th>
                  <th>NOTE</th>
                  <th>REPAIR / ACTION</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    data-notification-target={item.id === linkedEquipmentId ? 'true' : undefined}
                    style={item.id === linkedEquipmentId ? { background: '#fff8e6', outline: '2px solid #d59b3d', outlineOffset: '-2px' } : undefined}
                  >
                    <td className="tx-mono">{item.assetTag}</td>
                    <td><b className="tx-strong">{item.name}</b></td>
                    <td>{item.availableQuantity} of {item.totalQuantity}</td>
                    <td><EquipmentStateBadge state={item.state} /></td>
                    <td>{item.location}</td>
                    <td className="tx-wrap">{item.note || '—'}</td>
                    <td>
                      {item.state === 'FAULTY' && (
                        <div><span className="tx-status tx-danger"><i aria-hidden="true" />Fault reported</span></div>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        aria-expanded={selectedEquipmentId === item.id}
                        onClick={() => setSelectedEquipmentId((current) => current === item.id ? null : item.id)}
                      >
                        <Wrench size={13} />Repair history
                      </button>
                      {item.state !== 'FAULTY' && (
                        <Link className="tx-link-button" to={`/multimedia/equipment/report-fault?equipment=${encodeURIComponent(item.id)}`}>
                          <TriangleAlert size={13} />Report fault
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr><td colSpan={7} className="live-empty">No equipment registered yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {selectedEquipmentId && (
        <section className="live-panel" aria-label="Equipment repair history">
          <div className="live-page-heading">
            <div>
              <p className="eyebrow">EQUIPMENT · REPAIRS</p>
              <h2>{items.find((item) => item.id === selectedEquipmentId)?.name ?? 'Repair history'}</h2>
            </div>
            <button type="button" className="btn btn-outline" onClick={() => setSelectedEquipmentId(null)}>Close history</button>
          </div>
          {faultHistoryQuery.isLoading ? <Loading label="Loading repair history…" /> : null}
          {!faultHistoryQuery.isLoading && (faultHistoryQuery.data?.length ?? 0) === 0 && (
            <p>No faults have been reported for this equipment.</p>
          )}
          <div className="tx-stack">
            {(faultHistoryQuery.data ?? []).map((report) => (
              <RepairReport
                key={report.id}
                report={report}
                equipmentId={selectedEquipmentId}
                canManage={canManageRepairs}
                onUpdate={updateRepairRecord}
                pending={updateRepair.isPending}
              />
            ))}
          </div>
          {!canManageRepairs && <p className="field-note">Repair assignment and status updates are available to Multimedia officers, coordinators, and administrators.</p>}
        </section>
      )}
    </div>
  );
}
