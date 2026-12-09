import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import { useAuth } from '../../hooks/useAuth';
import { isChargeNurseUser, getDefaultNurseActivityContext } from '../../utils/nurseRole';
import {
  ClipboardCheck, Users, Clock, RefreshCw, Droplets, Activity,
  Pill, ArrowRightLeft, Ambulance, CheckCircle2, ShieldCheck, FileText, X
} from 'lucide-react';

const SHIFT_LABELS = {
  morning: 'Morning Shift (7-3 • 7:00 AM – 3:00 PM)',
  afternoon: 'Afternoon Shift (3-11 • 3:00 PM – 11:00 PM)',
  night: 'Night Shift (11-7 • 11:00 PM – 7:00 AM)',
};

export default function ShiftEndorsement() {
  const { user } = useAuth();
  const canSignOff = isChargeNurseUser(user) || user?.role === 'doctor';
  const canWriteNotes = user?.role === 'nurse' || user?.role === 'admin' || user?.role === 'doctor';
  const [data, setData] = useState(null);
  const [shiftFilter, setShiftFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [signingOff, setSigningOff] = useState(false);
  const [endorsementNotes, setEndorsementNotes] = useState('');
  const [notesModalPatient, setNotesModalPatient] = useState(null);
  const [darForm, setDarForm] = useState({ dar_data: '', dar_assessment: '', dar_result: '', notes: '' });
  const [savingNote, setSavingNote] = useState(false);
  const [modalError, setModalError] = useState('');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const fetchEndorsement = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const res = await api.get('/nursing-activities/shift-endorsement', {
        params: shiftFilter ? { shift: shiftFilter } : undefined,
      });
      setData(res.data?.data || null);
    } catch (err) {
      console.error('Failed to load shift endorsement:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [shiftFilter]);

  useEffect(() => {
    fetchEndorsement();
  }, [fetchEndorsement]);

  usePortalSync(
    ['admission:created', 'admission:discharged', 'admission:updated', 'admission:room_transferred', 'admission:external_transferred', 'nursing_activity:created', 'schedule:updated'],
    () => fetchEndorsement(true)
  );

  async function handleAcknowledgePatient(p) {
    setError('');
    try {
      await api.post('/nursing-activities', {
        admission_id: p.admissionId,
        patient_id: p.patient?.id,
        activity_type: 'shift_endorsement',
        staff_role_context: user?.role === 'doctor' ? 'doctor' : 'charge_nurse',
        shift: shiftFilter || data?.shift,
        title: `Shift Endorsement Confirmed (${SHIFT_LABELS[data?.shift] || data?.shift})`,
        notes: `Tally & chart confirmed by ${user?.first_name} ${user?.last_name}`,
      });
      setSuccess(`Endorsement acknowledged for ${p.patient?.first_name} ${p.patient?.last_name}.`);
      fetchEndorsement(true);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to acknowledge endorsement.');
    }
  }

  async function handleBatchSignOff() {
    setSigningOff(true);
    setError('');
    try {
      const res = await api.post('/nursing-activities/shift-endorsement/sign-off', {
        shift: shiftFilter || data?.shift,
        notes: endorsementNotes.trim() || undefined,
      });
      setSuccess(res.data?.message || 'Ward shift endorsement signed off.');
      setEndorsementNotes('');
      fetchEndorsement(true);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to sign off shift endorsement.');
    } finally {
      setSigningOff(false);
    }
  }

  function openNurseNotesModal(p) {
    setNotesModalPatient(p);
    setDarForm({ dar_data: '', dar_assessment: '', dar_result: '', notes: '' });
    setModalError('');
  }

  async function handleSubmitNurseNote({ alsoEndorse = false } = {}) {
    if (!notesModalPatient) return;
    if (!darForm.dar_data.trim() && !darForm.dar_assessment.trim() && !darForm.dar_result.trim() && !darForm.notes.trim()) {
      setModalError('Please enter at least one DAR field (Data, Assessment/Action, Result) or remarks.');
      return;
    }

    setSavingNote(true);
    setModalError('');
    try {
      const targetShift = shiftFilter || data?.shift;
      const roleCtx = getDefaultNurseActivityContext(user);
      await api.post('/nursing-activities', {
        admission_id: notesModalPatient.admissionId,
        patient_id: notesModalPatient.patient?.id,
        activity_type: 'dar_note',
        staff_role_context: roleCtx,
        shift: targetShift,
        title: `Nurse's Note (DAR • ${targetShift})`,
        details: {
          data: darForm.dar_data.trim(),
          assessment: darForm.dar_assessment.trim(),
          result: darForm.dar_result.trim(),
        },
        notes: darForm.notes.trim() || null,
      });

      if (alsoEndorse && canSignOff) {
        await api.post('/nursing-activities', {
          admission_id: notesModalPatient.admissionId,
          patient_id: notesModalPatient.patient?.id,
          activity_type: 'shift_endorsement',
          staff_role_context: user?.role === 'doctor' ? 'doctor' : 'charge_nurse',
          shift: targetShift,
          title: `Shift Endorsement Confirmed (${SHIFT_LABELS[targetShift] || targetShift})`,
          notes: `Endorsed to next shift with Nurse's Note by ${user?.first_name} ${user?.last_name}`,
        });
      }

      setSuccess(
        alsoEndorse
          ? `Nurse's Note saved and ${notesModalPatient.patient?.first_name} ${notesModalPatient.patient?.last_name} endorsed to next shift.`
          : `Nurse's Note (DAR) recorded for ${notesModalPatient.patient?.first_name} ${notesModalPatient.patient?.last_name}.`
      );
      setNotesModalPatient(null);
      fetchEndorsement(true);
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to save Nurse Note.');
    } finally {
      setSavingNote(false);
    }
  }

  const patients = data?.patients || [];
  const activeShift = data?.shift || 'morning';

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      {success && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', background: '#dcfce7', color: '#166534', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>
          <CheckCircle2 size={18} /> {success}
        </div>
      )}
      {error && (
        <div style={{ padding: '12px 16px', background: '#fee2e2', color: '#991b1b', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* ── Shift & Census Tally Banner ── */}
      <div className="id-card" style={{ marginBottom: 20, borderLeft: '4px solid #3b82f6' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ flex: '1 1 min(100%, 300px)', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#3b82f6' }}>
              <Clock size={14} /> {SHIFT_LABELS[activeShift] || activeShift}
            </div>
            <h2 style={{ margin: '4px 0 4px', fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-main, #0f172a)' }}>
              Ward Shift Endorsement &amp; Census Tally
            </h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
              1:1 outgoing vs. incoming ward patient count, medication baskets, IV fluids, DAR notes, and per-nurse activity logs.
            </p>
          </div>

          <div className="endorsement-controls-wrap">
            <div className="endorsement-kpi-pair">
              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.25)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#2563eb' }}>Total Ward Census</div>
                <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#1d4ed8', lineHeight: 1.1 }}>{data?.censusCount ?? 0}</div>
              </div>

              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#d97706' }}>Pending Transfers</div>
                <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#b45309', lineHeight: 1.1 }}>{data?.pendingExternalTransferCount ?? 0}</div>
              </div>
            </div>

            <div className="endorsement-filter-pair">
              <select
                value={shiftFilter}
                onChange={(e) => setShiftFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--admin-card-border, #cbd5e1)', background: 'var(--input-bg, #fff)', fontSize: '0.86rem' }}
              >
                <option value="">Current Shift (Auto)</option>
                <option value="morning">Morning (7-3 • 7AM–3PM)</option>
                <option value="afternoon">Afternoon (3-11 • 3PM–11PM)</option>
                <option value="night">Night (11-7 • 11PM–7AM)</option>
              </select>

              <button
                type="button"
                onClick={() => fetchEndorsement(true)}
                disabled={refreshing}
                className="action-btn outline"
                style={{ gap: 6, flexShrink: 0 }}
              >
                <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
                Refresh
              </button>
            </div>
          </div>
        </div>

        {canSignOff && patients.length > 0 && (
          <div style={{
            marginTop: 14,
            paddingTop: 14,
            borderTop: '1px dashed var(--admin-card-border, #cbd5e1)',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}>
            <ShieldCheck size={16} color="#7c3aed" />
            <input
              type="text"
              value={endorsementNotes}
              onChange={(e) => setEndorsementNotes(e.target.value)}
              placeholder="Optional Charge Nurse shift endorsement summary / incoming reminders..."
              style={{
                flex: '1 1 min(100%, 240px)',
                minWidth: 0,
                padding: '8px 12px',
                borderRadius: 8,
                border: '1px solid var(--admin-card-border, #cbd5e1)',
                background: 'var(--input-bg, #fff)',
                fontSize: '0.84rem',
              }}
            />
            <button
              type="button"
              onClick={handleBatchSignOff}
              disabled={signingOff}
              className="action-btn primary"
              style={{ gap: 6, background: '#7c3aed', fontSize: '0.84rem' }}
            >
              <ClipboardCheck size={14} />
              {signingOff ? 'Signing Off...' : `Sign Off Entire Shift (${patients.length})`}
            </button>
          </div>
        )}
      </div>

      {/* ── Patient Endorsement Cards ── */}
      {loading ? (
        <div className="id-card" style={{ textAlign: 'center', padding: 48, color: '#64748b' }}>
          Loading ward endorsement census...
        </div>
      ) : patients.length === 0 ? (
        <div className="id-card" style={{ textAlign: 'center', padding: 48, color: '#64748b' }}>
          <Users size={36} style={{ opacity: 0.35, marginBottom: 10 }} />
          <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text-main, #334155)' }}>Ward Census: 0 Active Inpatients</div>
          <p style={{ margin: '6px 0 0', fontSize: '0.88rem' }}>Admitted patients and their shift activities will appear here for 1:1 handover.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {patients.map((p) => {
            const ivDetails = p.latestIv?.details || {};
            const vDetails = p.latestVitals?.details || {};
            const darDetails = p.latestDar?.details || {};

            return (
              <div key={p.admissionId} className="id-card" style={{ padding: '18px 22px', margin: 0 }}>
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, paddingBottom: 12, borderBottom: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-main, #0f172a)' }}>
                        {p.patient?.first_name} {p.patient?.last_name}
                      </h3>
                      <span className="badge active">
                        {p.room?.room_number || 'Unassigned'}{p.bed ? ` • ${p.bed.bed_number}` : ''}
                      </span>
                      {p.oxygenRequired && <span className="badge error">O2 Required</span>}
                      {p.watcherCount > 1 && <span className="badge pending">{p.watcherCount} Bantay</span>}
                      {p.pendingExternalTransfer && (
                        <span className="badge error" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Ambulance size={12} /> Pending Transfer → {p.pendingExternalTransfer.destination_hospital}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 4 }}>
                      Doctor: <strong>Dr. {p.doctor?.first_name} {p.doctor?.last_name}</strong>
                      {p.diagnosis ? ` • Diagnosis: ${p.diagnosis}` : ''}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {p.shiftEndorsed && (
                      <span className="badge active" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircle2 size={12} /> Endorsed
                      </span>
                    )}
                    {canWriteNotes && (
                      <button
                        type="button"
                        onClick={() => openNurseNotesModal(p)}
                        className="action-btn primary"
                        style={{ fontSize: '0.78rem', padding: '6px 12px', gap: 6, background: '#7c3aed' }}
                      >
                        <FileText size={14} /> Nurse&apos;s Notes (DAR)
                      </button>
                    )}
                    {canSignOff && (
                      <button
                        type="button"
                        onClick={() => handleAcknowledgePatient(p)}
                        className="action-btn outline"
                        style={{ fontSize: '0.78rem', padding: '6px 12px', gap: 6 }}
                      >
                        <ClipboardCheck size={14} /> {p.shiftEndorsed ? 'Re-confirm Tally' : 'Acknowledge Tally'}
                      </button>
                    )}
                  </div>
                </div>

                {/* 4-Column Handover Summary Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 12, marginTop: 14 }}>
                  {/* 1. Medications Summary */}
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--search-box-bg, #f8fafc)', border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#2563eb', marginBottom: 6 }}>
                      <Pill size={13} /> Today&apos;s Medications
                    </div>
                    <div style={{ fontSize: '0.84rem', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ color: '#16a34a', fontWeight: 700 }}>{p.medicationsSummary?.completed || 0} Done</span>
                      <span style={{ color: '#d97706', fontWeight: 700 }}>{p.medicationsSummary?.pending || 0} Pending</span>
                      <span style={{ color: '#dc2626', fontWeight: 700 }}>{p.medicationsSummary?.missedOrRefused || 0} Missed</span>
                    </div>
                  </div>

                  {/* 2. IV Fluid (Swero) */}
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--search-box-bg, #f8fafc)', border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#0284c7', marginBottom: 6 }}>
                      <Droplets size={13} /> IV Fluid (Swero)
                    </div>
                    {p.latestIv ? (
                      <div style={{ fontSize: '0.82rem' }}>
                        <strong>
                          {ivDetails.bottle_no ? `Bot. #${ivDetails.bottle_no} • ` : ''}
                          {ivDetails.fluid || p.latestIv.title}
                        </strong>
                        {ivDetails.volume ? ` (${ivDetails.volume})` : ''}
                        {ivDetails.rate ? ` • ${ivDetails.rate}` : ''}
                        {ivDetails.target_hours ? ` • ${ivDetails.target_hours}h` : ''}
                        <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>
                          By {p.latestIv.performedBy?.first_name} {p.latestIv.performedBy?.last_name} ({new Date(p.latestIv.performed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>No IV fluid logged</div>
                    )}
                  </div>

                  {/* 3. Vital Signs */}
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--search-box-bg, #f8fafc)', border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#10b981', marginBottom: 6 }}>
                      <Activity size={13} /> Latest Vital Signs
                    </div>
                    {p.latestVitals ? (
                      <div style={{ fontSize: '0.82rem' }}>
                        <span>
                          {[
                            vDetails.bp && `BP ${vDetails.bp}`,
                            vDetails.pr && `PR ${vDetails.pr}`,
                            vDetails.temp && `T ${vDetails.temp}°C`,
                            vDetails.o2_sat && `O2 ${vDetails.o2_sat}%`,
                          ].filter(Boolean).join(' • ') || p.latestVitals.title}
                        </span>
                        <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>
                          By {p.latestVitals.performedBy?.first_name} {p.latestVitals.performedBy?.last_name}
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>No vitals logged yet</div>
                    )}
                  </div>

                  {/* 4. Nurse's Notes (DAR) & Transfers */}
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--search-box-bg, #f8fafc)', border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#8b5cf6' }}>
                        <FileText size={13} /> Nurse&apos;s Notes (DAR)
                      </div>
                      {(p.darNotes?.length > 0) && (
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#8b5cf6' }}>{p.darNotes.length}</span>
                      )}
                    </div>
                    {p.latestDar ? (
                      <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {darDetails.data && <div><strong>D:</strong> {darDetails.data}</div>}
                        {darDetails.assessment && <div><strong>A:</strong> {darDetails.assessment}</div>}
                        {darDetails.result && <div><strong>R:</strong> {darDetails.result}</div>}
                        {!darDetails.data && !darDetails.assessment && !darDetails.result && (
                          <div>{p.latestDar.notes || p.latestDar.title}</div>
                        )}
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2 }}>
                          By {p.latestDar.performedBy?.first_name} {p.latestDar.performedBy?.last_name} ({p.latestDar.shift?.toUpperCase()})
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>No Nurse&apos;s Notes recorded yet</div>
                    )}
                    {p.recentRoomTransfers?.length > 0 && (
                      <div style={{ fontSize: '0.74rem', color: '#0284c7', marginTop: 4, fontWeight: 600 }}>
                        <ArrowRightLeft size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                        Moved: {p.recentRoomTransfers[0].fromRoom?.room_number} → {p.recentRoomTransfers[0].toRoom?.room_number}
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent Per-Activity Accountability Chips */}
                {p.recentActivities?.length > 0 && (
                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--admin-card-border, #e2e8f0)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>Recent Logged Actions:</span>
                    {p.recentActivities.slice(0, 5).map((act) => (
                      <span
                        key={act.id}
                        style={{
                          fontSize: '0.74rem',
                          padding: '3px 8px',
                          borderRadius: 6,
                          background: 'rgba(148, 163, 184, 0.12)',
                          color: 'var(--text-main, #334155)',
                        }}
                      >
                        <strong>{act.title || act.activity_type?.replace(/_/g, ' ')}</strong> — {act.performedBy?.first_name} {act.performedBy?.last_name} ({new Date(act.performed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Nurse's Notes (DAR Format) — Shift Endorsement Modal ── */}
      {notesModalPatient && (
        <div className="modal-overlay" onClick={() => setNotesModalPatient(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={18} color="#8b5cf6" /> Nurses Notes (DAR Format)
                </h3>
                <p className="modal-subtitle">
                  {notesModalPatient.patient?.first_name} {notesModalPatient.patient?.last_name}
                  {notesModalPatient.patient?.age ? ` • ${notesModalPatient.patient.age} yrs` : ''}
                  {notesModalPatient.patient?.gender ? ` (${notesModalPatient.patient.gender})` : ''}
                  {' '}• {notesModalPatient.room?.room_number || 'Ward'}{notesModalPatient.bed ? ` (${notesModalPatient.bed.bed_number})` : ''}
                  {' '}• {SHIFT_LABELS[shiftFilter || activeShift] || activeShift}
                </p>
              </div>
              <button type="button" className="modal-close" onClick={() => setNotesModalPatient(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              {modalError && <div className="modal-alert-error">{modalError}</div>}

              <div className="modal-subcard" style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: '0.78rem', color: 'var(--admin-text-muted, #64748b)', marginBottom: 12 }}>
                  <span>Attending Physician: <strong style={{ color: 'var(--admin-text)' }}>Dr. {notesModalPatient.doctor?.first_name} {notesModalPatient.doctor?.last_name}</strong></span>
                  <span>Logged by: <strong style={{ color: 'var(--admin-text)' }}>{user?.first_name} {user?.last_name}</strong></span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="modal-form-group">
                    <label>D — Data (Subjective &amp; Objective Endorsement Data)</label>
                    <textarea
                      rows={2}
                      value={darForm.dar_data}
                      onChange={(e) => setDarForm({ ...darForm, dar_data: e.target.value })}
                      placeholder="Patient status, complaints, vital signs summary, IV / diet intake..."
                    />
                  </div>
                  <div className="modal-form-group">
                    <label>A — Assessment / Action (Nursing Interventions Taken)</label>
                    <textarea
                      rows={2}
                      value={darForm.dar_assessment}
                      onChange={(e) => setDarForm({ ...darForm, dar_assessment: e.target.value })}
                      placeholder="Interventions, medications/orders carried out, referrals or precautions..."
                    />
                  </div>
                  <div className="modal-form-group">
                    <label>R — Result / Response (Outcome &amp; Endorsement Reminders)</label>
                    <textarea
                      rows={2}
                      value={darForm.dar_result}
                      onChange={(e) => setDarForm({ ...darForm, dar_result: e.target.value })}
                      placeholder="Patient response, pending labs, tasks for incoming shift..."
                    />
                  </div>
                  <div className="modal-form-group" style={{ marginBottom: 0 }}>
                    <label>Additional Endorsement Remarks (Optional)</label>
                    <input
                      value={darForm.notes}
                      onChange={(e) => setDarForm({ ...darForm, notes: e.target.value })}
                      placeholder="Extra reminders for incoming shift nurse..."
                    />
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', marginBottom: 8 }}>
                Previous Shift Nurse&apos;s Notes ({(notesModalPatient.darNotes || (notesModalPatient.latestDar ? [notesModalPatient.latestDar] : [])).length})
              </div>
              {(() => {
                const list = notesModalPatient.darNotes || (notesModalPatient.latestDar ? [notesModalPatient.latestDar] : []);
                if (list.length === 0) {
                  return (
                    <div style={{ padding: 14, textAlign: 'center', fontSize: '0.84rem', color: '#94a3b8', background: 'var(--search-box-bg)', borderRadius: 8 }}>
                      No previous Nurse&apos;s Notes recorded for this patient yet.
                    </div>
                  );
                }
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {list.map((note) => {
                      const d = note.details || {};
                      return (
                        <div key={note.id} style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--search-box-bg)', border: '1px solid var(--admin-card-border)', fontSize: '0.82rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                            <strong style={{ color: '#8b5cf6' }}>Shift: {note.shift?.toUpperCase()} &bull; {new Date(note.performed_at).toLocaleString()}</strong>
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#2563eb' }}>
                              By {note.performedBy?.first_name} {note.performedBy?.last_name}
                            </span>
                          </div>
                          {d.data && <div><strong>D:</strong> {d.data}</div>}
                          {d.assessment && <div><strong>A:</strong> {d.assessment}</div>}
                          {d.result && <div><strong>R:</strong> {d.result}</div>}
                          {note.notes && <div style={{ color: '#64748b', fontStyle: 'italic', marginTop: 2 }}>{note.notes}</div>}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            <div className="modal-footer" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="admin-btn-secondary" onClick={() => setNotesModalPatient(null)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={savingNote}
                onClick={() => handleSubmitNurseNote({ alsoEndorse: false })}
                className="action-btn outline"
                style={{ padding: '9px 14px', fontSize: '0.84rem' }}
              >
                {savingNote ? 'Saving...' : "Save Nurse's Note"}
              </button>
              {canSignOff && (
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={() => handleSubmitNurseNote({ alsoEndorse: true })}
                  className="admin-btn-primary"
                  style={{ background: '#7c3aed' }}
                >
                  {savingNote ? 'Saving...' : 'Save Note & Endorse to Next Shift'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
