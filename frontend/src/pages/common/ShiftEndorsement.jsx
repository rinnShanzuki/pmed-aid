import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import { useAuth } from '../../hooks/useAuth';
import {
  ClipboardCheck, Users, Clock, RefreshCw, Droplets, Activity,
  Pill, ArrowRightLeft, Ambulance, CheckCircle2
} from 'lucide-react';

const SHIFT_LABELS = {
  morning: 'Morning Shift (7:00 AM – 3:00 PM)',
  afternoon: 'Afternoon Shift (3:00 PM – 11:00 PM)',
  night: 'Night Shift (11:00 PM – 7:00 AM)',
};

export default function ShiftEndorsement() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [shiftFilter, setShiftFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [success, setSuccess] = useState('');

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
    ['admission:created', 'admission:discharged', 'admission:room_transferred', 'admission:external_transferred', 'nursing_activity:created', 'schedule:updated'],
    () => fetchEndorsement(true)
  );

  async function handleAcknowledgePatient(p) {
    try {
      await api.post('/nursing-activities', {
        admission_id: p.admissionId,
        patient_id: p.patient?.id,
        activity_type: 'shift_endorsement',
        staff_role_context: user?.role === 'doctor' ? 'doctor' : 'charge_nurse',
        title: `Shift Endorsement Confirmed (${SHIFT_LABELS[data?.shift] || data?.shift})`,
        notes: `Tally & chart confirmed by ${user?.first_name} ${user?.last_name}`,
      });
      setSuccess(`Endorsement acknowledged for ${p.patient?.first_name} ${p.patient?.last_name}.`);
      fetchEndorsement(true);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error(err);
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

      {/* ── Shift & Census Tally Banner ── */}
      <div className="id-card" style={{ marginBottom: 20, borderLeft: '4px solid #3b82f6' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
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

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ padding: '10px 18px', borderRadius: 10, background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.25)', textAlign: 'center' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#2563eb' }}>Total Ward Census</div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#1d4ed8', lineHeight: 1.1 }}>{data?.censusCount ?? 0}</div>
            </div>

            <div style={{ padding: '10px 18px', borderRadius: 10, background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)', textAlign: 'center' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#d97706' }}>Pending Transfers</div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#b45309', lineHeight: 1.1 }}>{data?.pendingExternalTransferCount ?? 0}</div>
            </div>

            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--admin-card-border, #cbd5e1)', background: 'var(--input-bg, #fff)', fontSize: '0.86rem' }}
            >
              <option value="">Current Shift (Auto)</option>
              <option value="morning">Morning (7AM–3PM)</option>
              <option value="afternoon">Afternoon (3PM–11PM)</option>
              <option value="night">Night (11PM–7AM)</option>
            </select>

            <button
              type="button"
              onClick={() => fetchEndorsement(true)}
              disabled={refreshing}
              className="action-btn outline"
              style={{ gap: 6 }}
            >
              <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
              Refresh
            </button>
          </div>
        </div>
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

                  {['nurse', 'doctor', 'admin'].includes(user?.role) && (
                    <button
                      type="button"
                      onClick={() => handleAcknowledgePatient(p)}
                      className="action-btn outline"
                      style={{ fontSize: '0.78rem', padding: '6px 12px', gap: 6 }}
                    >
                      <ClipboardCheck size={14} /> Acknowledge Tally
                    </button>
                  )}
                </div>

                {/* 4-Column Handover Summary Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginTop: 14 }}>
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
                        <strong>{ivDetails.fluid || p.latestIv.title}</strong>
                        {ivDetails.rate ? ` (${ivDetails.rate}` : ''}{ivDetails.target_hours ? ` • ${ivDetails.target_hours}h)` : ivDetails.rate ? ')' : ''}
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

                  {/* 4. Latest DAR Note / Transfers */}
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--search-box-bg, #f8fafc)', border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#8b5cf6', marginBottom: 6 }}>
                      <ArrowRightLeft size={13} /> DAR Note &amp; Room Moves
                    </div>
                    {p.latestDar ? (
                      <div style={{ fontSize: '0.8rem' }}>
                        {darDetails.assessment || darDetails.data || p.latestDar.notes || p.latestDar.title}
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          By {p.latestDar.performedBy?.first_name} {p.latestDar.performedBy?.last_name}
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>No DAR notes yet</div>
                    )}
                    {p.recentRoomTransfers?.length > 0 && (
                      <div style={{ fontSize: '0.74rem', color: '#0284c7', marginTop: 4, fontWeight: 600 }}>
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
    </div>
  );
}
