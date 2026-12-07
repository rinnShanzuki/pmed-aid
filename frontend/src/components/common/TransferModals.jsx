import { useState, useEffect } from 'react';
import api from '../../services/api';
import { X, ArrowRightLeft, Ambulance, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';

const INTERNAL_TRANSFER_REASONS = [
  'X-ray / Lab TB-positive — move to Isolation',
  'Doctor rounds reassessment / isolation cohorting',
  'Communicable / burn precaution',
  'Ward bed rebalancing / patient comfort',
];

const CALAPAN_HOSPITALS = [
  'Oriental Mindoro Provincial Hospital (Calapan)',
  'Calapan Doctors Medical Center (Calapan)',
  'Maria Estrella General Hospital (Calapan)',
  'Luna Goco Medical Center (Calapan)',
];

const EXTERNAL_REASONS = [
  'CVD / Stroke — requires neurologist & CT scan',
  'Cardiovascular disease / cardiac arrest',
  'Surgical / AP operation needed',
  'Caesarean section (OB management)',
  'Requires specialist / higher-level imaging',
];

/**
 * Reusable modal suite for:
 * - 'room_transfer': Direct internal room/bed move
 * - 'external_transfer': Stage 1 referral to Calapan / Hospital of Choice
 * - 'external_transfer_confirm': Stage 2 confirm departure (Go Signal) or cancel
 */
export default function TransferModals({ mode, admission, onClose, onCompleted }) {
  const [rooms, setRooms] = useState([]);
  const [roomHistory, setRoomHistory] = useState([]);
  const [pendingExternal, setPendingExternal] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [roomForm, setRoomForm] = useState({
    to_room_id: '',
    to_bed_id: '',
    reason: INTERNAL_TRANSFER_REASONS[0],
    notes: '',
  });

  const [extForm, setExtForm] = useState({
    destination_hospital: CALAPAN_HOSPITALS[0],
    referral_reason: EXTERNAL_REASONS[0],
    lab_results_attached: '',
    endorsement_notes: '',
  });

  const [confirmNotes, setConfirmNotes] = useState('');

  useEffect(() => {
    if (!mode || !admission) return;
    setError('');

    if (mode === 'room_transfer') {
      Promise.all([
        api.get('/rooms/available'),
        api.get(`/admissions/${admission.id}/room-transfers`),
      ])
        .then(([rRes, histRes]) => {
          const availableList = rRes.data?.data || [];
          setRooms(availableList);
          setRoomHistory(histRes.data?.data || []);
          const firstOther = availableList.find((r) => String(r.id) !== String(admission.room_id)) || availableList[0];
          const firstBed = firstOther && !firstOther.is_flexible
            ? (firstOther.beds || []).find((b) => !b.is_occupied)
            : null;
          setRoomForm({
            to_room_id: firstOther ? firstOther.id : '',
            to_bed_id: firstBed ? firstBed.id : '',
            reason: INTERNAL_TRANSFER_REASONS[0],
            notes: '',
          });
        })
        .catch(() => setError('Failed to load rooms or transfer history.'));
    } else if (mode === 'external_transfer') {
      setExtForm({
        destination_hospital: CALAPAN_HOSPITALS[0],
        referral_reason: EXTERNAL_REASONS[0],
        lab_results_attached: '',
        endorsement_notes: '',
      });
    } else if (mode === 'external_transfer_confirm') {
      api
        .get(`/admissions/${admission.id}/external-transfers`)
        .then((res) => {
          const list = res.data?.data || [];
          const activeReq = list.find((t) => t.status === 'pending_confirmation') || list[0] || null;
          setPendingExternal(activeReq);
          setConfirmNotes(activeReq?.endorsement_notes || '');
        })
        .catch(() => setError('Failed to load external referral details.'));
    }
  }, [mode, admission]);

  if (!mode || !admission) return null;

  const selectedToRoom = rooms.find((r) => String(r.id) === String(roomForm.to_room_id));
  const freeBeds = selectedToRoom && !selectedToRoom.is_flexible
    ? (selectedToRoom.beds || []).filter((b) => !b.is_occupied)
    : [];

  function handleRoomChange(nextRoomId) {
    const target = rooms.find((r) => String(r.id) === String(nextRoomId));
    const firstBed = target && !target.is_flexible ? (target.beds || []).find((b) => !b.is_occupied) : null;
    setRoomForm((prev) => ({
      ...prev,
      to_room_id: nextRoomId,
      to_bed_id: firstBed ? firstBed.id : '',
    }));
  }

  async function handleSubmitRoomTransfer(e) {
    e.preventDefault();
    if (!roomForm.to_room_id) {
      setError('Please select a destination room/ward.');
      return;
    }
    if (selectedToRoom && !selectedToRoom.is_flexible && (selectedToRoom.beds || []).length > 0 && !roomForm.to_bed_id) {
      setError('Please select a free bed in the destination room.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/admissions/${admission.id}/transfer-room`, {
        to_room_id: roomForm.to_room_id,
        to_bed_id: roomForm.to_bed_id || null,
        reason: roomForm.reason,
        notes: roomForm.notes || null,
      });
      onCompleted?.('Patient transferred to new room/bed.');
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to transfer patient.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitExternalTransfer(e) {
    e.preventDefault();
    if (!extForm.destination_hospital.trim() || !extForm.referral_reason.trim()) {
      setError('Destination hospital and referral reason are required.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/admissions/${admission.id}/external-transfer`, {
        destination_hospital: extForm.destination_hospital.trim(),
        referral_reason: extForm.referral_reason.trim(),
        lab_results_attached: extForm.lab_results_attached.trim() || null,
        endorsement_notes: extForm.endorsement_notes.trim() || null,
      });
      onCompleted?.(`External transfer initiated to ${extForm.destination_hospital}. Patient stays active until receiving hospital confirms.`);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log external transfer.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDeparture() {
    if (!pendingExternal) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/external-transfers/${pendingExternal.id}/confirm`, {
        endorsement_notes: confirmNotes || null,
      });
      onCompleted?.(`Departure confirmed. Patient transferred to ${pendingExternal.destination_hospital} and bed freed.`);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to confirm external transfer.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelExternal() {
    if (!pendingExternal) return;
    if (!window.confirm('Cancel this pending external transfer and return patient status to Admitted?')) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/external-transfers/${pendingExternal.id}/cancel`);
      onCompleted?.('Pending external transfer cancelled.');
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to cancel referral.');
    } finally {
      setSubmitting(false);
    }
  }

  const pName = `${admission.patient?.first_name || ''} ${admission.patient?.last_name || ''}`.trim();
  const currentLocation = `${admission.room?.room_number || 'Unassigned'}${admission.bed?.bed_number ? ` • ${admission.bed.bed_number}` : ''}`;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal pmed-form-modal" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {mode === 'room_transfer' ? (
                <><ArrowRightLeft size={18} color="#3b82f6" /> Internal Room / Bed Transfer</>
              ) : mode === 'external_transfer' ? (
                <><Ambulance size={18} color="#f59e0b" /> External Transfer / Referral (Calapan)</>
              ) : (
                <><Ambulance size={18} color="#ef4444" /> Confirm External Transfer Departure</>
              )}
            </h3>
            <p className="modal-subtitle">
              {pName} &bull; Current Location: <strong>{currentLocation}</strong>
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* ── MODE 1: INTERNAL ROOM TRANSFER ── */}
        {mode === 'room_transfer' && (
          <form className="modal-form" onSubmit={handleSubmitRoomTransfer}>
            <div className="modal-body" style={{ maxHeight: '68vh', overflowY: 'auto' }}>
              {error && <div className="modal-alert-error">{error}</div>}

              <div className="modal-form-row">
                <div className="modal-form-group">
                  <label>Destination Room / Ward *</label>
                  <select value={roomForm.to_room_id} onChange={(e) => handleRoomChange(e.target.value)} required>
                    <option value="">Select destination room</option>
                    {rooms.map((r) => {
                      const free = (r.beds || []).filter((b) => !b.is_occupied).length;
                      const tot = (r.beds || []).length;
                      return (
                        <option key={r.id} value={r.id}>
                          {r.room_number} — {r.is_flexible ? 'Flexible' : `${free}/${tot} free`}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedToRoom?.is_flexible ? (
                  <div className="modal-form-group">
                    <label>Destination Bed</label>
                    <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(16, 185, 129, 0.1)', color: '#059669', fontSize: '0.82rem', fontWeight: 600 }}>
                      Flexible Ward (no fixed bed lock)
                    </div>
                  </div>
                ) : (
                  <div className="modal-form-group">
                    <label>Destination Bed *</label>
                    <select value={roomForm.to_bed_id} onChange={(e) => setRoomForm({ ...roomForm, to_bed_id: e.target.value })} required={freeBeds.length > 0}>
                      <option value="">Select free bed</option>
                      {freeBeds.map((b) => (
                        <option key={b.id} value={b.id}>{b.bed_number}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="modal-form-group">
                <label>Reason for Transfer *</label>
                <input
                  list="room-transfer-reasons"
                  value={roomForm.reason}
                  onChange={(e) => setRoomForm({ ...roomForm, reason: e.target.value })}
                  placeholder="e.g. X-ray TB-positive -> Isolation"
                  required
                />
                <datalist id="room-transfer-reasons">
                  {INTERNAL_TRANSFER_REASONS.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>

              <div className="modal-form-group">
                <label>Endorsement / Chart Move Notes (Optional)</label>
                <textarea
                  value={roomForm.notes}
                  onChange={(e) => setRoomForm({ ...roomForm, notes: e.target.value })}
                  placeholder="e.g. Chart & 24-hr medication basket moved; oxygen setup requested..."
                />
              </div>

              {roomHistory.length > 0 && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', marginBottom: 8 }}>
                    Previous Room Transfers ({roomHistory.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {roomHistory.map((h) => (
                      <div key={h.id} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--search-box-bg, #f8fafc)', fontSize: '0.8rem' }}>
                        <strong>{h.fromRoom?.room_number || 'N/A'}{h.fromBed ? ` (${h.fromBed.bed_number})` : ''}</strong>
                        {' → '}
                        <strong>{h.toRoom?.room_number}{h.toBed ? ` (${h.toBed.bed_number})` : ''}</strong>
                        <div style={{ color: '#64748b', marginTop: 2 }}>
                          {h.reason} &bull; By {h.transferredBy?.first_name} {h.transferredBy?.last_name} ({new Date(h.transferred_at).toLocaleString()})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="admin-btn-secondary" onClick={onClose}>Cancel</button>
              <button type="submit" className="admin-btn-primary" disabled={submitting}>
                {submitting ? 'Transferring...' : 'Confirm Room Transfer'}
              </button>
            </div>
          </form>
        )}

        {/* ── MODE 2: EXTERNAL REFERRAL (STAGE 1) ── */}
        {mode === 'external_transfer' && (
          <form className="modal-form" onSubmit={handleSubmitExternalTransfer}>
            <div className="modal-body" style={{ maxHeight: '68vh', overflowY: 'auto' }}>
              {error && <div className="modal-alert-error">{error}</div>}

              <div style={{ display: 'flex', gap: 8, padding: '10px 12px', borderRadius: 8, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)', color: '#d97706', fontSize: '0.82rem', marginBottom: 14 }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Patient remains in their RUR Hospital bed and continues receiving active medications until the receiving hospital confirms availability (&quot;Go Signal&quot;).
                </span>
              </div>

              <div className="modal-form-group">
                <label>Receiving Hospital of Choice (e.g. Calapan) *</label>
                <input
                  list="calapan-hospitals"
                  value={extForm.destination_hospital}
                  onChange={(e) => setExtForm({ ...extForm, destination_hospital: e.target.value })}
                  placeholder="Enter hospital chosen by patient/family"
                  required
                />
                <datalist id="calapan-hospitals">
                  {CALAPAN_HOSPITALS.map((h) => (
                    <option key={h} value={h} />
                  ))}
                </datalist>
              </div>

              <div className="modal-form-group">
                <label>Reason for Referral *</label>
                <input
                  list="external-reasons"
                  value={extForm.referral_reason}
                  onChange={(e) => setExtForm({ ...extForm, referral_reason: e.target.value })}
                  placeholder="e.g. CVD / Stroke — needs neurologist"
                  required
                />
                <datalist id="external-reasons">
                  {EXTERNAL_REASONS.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>

              <div className="modal-form-group">
                <label>Lab Results Attached / Endorsed</label>
                <input
                  value={extForm.lab_results_attached}
                  onChange={(e) => setExtForm({ ...extForm, lab_results_attached: e.target.value })}
                  placeholder="e.g. CBC, Serum Electrolytes, Chest X-ray copy"
                />
              </div>

              <div className="modal-form-group">
                <label>Referral Endorsement Notes</label>
                <textarea
                  value={extForm.endorsement_notes}
                  onChange={(e) => setExtForm({ ...extForm, endorsement_notes: e.target.value })}
                  placeholder="Complete clinical history, current meds, vitals, and ambulance coordination notes..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="admin-btn-secondary" onClick={onClose}>Cancel</button>
              <button type="submit" className="admin-btn-primary" disabled={submitting} style={{ background: '#d97706' }}>
                {submitting ? 'Initiating...' : 'Initiate Referral (Awaiting Go Signal)'}
              </button>
            </div>
          </form>
        )}

        {/* ── MODE 3: CONFIRM EXTERNAL DEPARTURE (STAGE 2) ── */}
        {mode === 'external_transfer_confirm' && (
          <div className="modal-form">
            <div className="modal-body" style={{ maxHeight: '68vh', overflowY: 'auto' }}>
              {error && <div className="modal-alert-error">{error}</div>}
              {!pendingExternal ? (
                <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>Loading referral record...</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#dc2626' }}>
                      Awaiting Receiving Hospital Confirmation
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '1.02rem', marginTop: 4 }}>
                      Destination: {pendingExternal.destination_hospital}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: 4 }}>
                      <strong>Reason:</strong> {pendingExternal.referral_reason}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Clock size={13} /> Requested: {new Date(pendingExternal.requested_at).toLocaleString()}
                    </div>
                  </div>

                  {pendingExternal.medications_endorsed && (
                    <div style={{ fontSize: '0.84rem', padding: '10px 12px', borderRadius: 8, background: 'var(--search-box-bg, #f8fafc)' }}>
                      <strong style={{ display: 'block', marginBottom: 4 }}>Medications Endorsed:</strong>
                      <span>{pendingExternal.medications_endorsed}</span>
                    </div>
                  )}

                  <div className="modal-form-group">
                    <label>Final Departure / Escort Notes</label>
                    <textarea
                      value={confirmNotes}
                      onChange={(e) => setConfirmNotes(e.target.value)}
                      placeholder="Ambulance departure time, escorting nurse/relative, vital signs at transfer..."
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={handleCancelExternal}
                disabled={submitting || !pendingExternal}
                style={{ color: '#ef4444' }}
              >
                Cancel Referral
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="admin-btn-secondary" onClick={onClose}>Close</button>
                <button
                  type="button"
                  className="admin-btn-primary"
                  onClick={handleConfirmDeparture}
                  disabled={submitting || !pendingExternal}
                  style={{ background: '#16a34a' }}
                >
                  <CheckCircle2 size={15} /> {submitting ? 'Finalizing...' : 'Go Signal Received — Confirm Transfer'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
