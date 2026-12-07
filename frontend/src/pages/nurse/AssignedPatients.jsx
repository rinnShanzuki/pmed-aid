import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import {
  Search, BedDouble, Users, Pill, QrCode, Clock, Stethoscope, X,
  RefreshCw, CheckCircle, ClipboardPlus, ArrowRightLeft, Ambulance, Activity
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import TransferModals from '../../components/common/TransferModals';

const ACTIVITY_TYPES = [
  { value: 'oral_medication', label: 'Oral Medication Given', roleDefault: 'medication_nurse' },
  { value: 'antibiotic_injection', label: 'Antibiotic / IV / IM Injection', roleDefault: 'medication_nurse' },
  { value: 'iv_fluid_start', label: 'IV Fluid (Swero) Started', roleDefault: 'nursing_attendant' },
  { value: 'iv_fluid_replace', label: 'IV Fluid (Swero) Replaced', roleDefault: 'nursing_attendant' },
  { value: 'vital_signs', label: 'Vital Signs Monitoring (q4h)', roleDefault: 'nursing_attendant' },
  { value: 'dar_note', label: "Nurse's Note (DAR Format)", roleDefault: 'charge_nurse' },
  { value: 'lab_specimen', label: 'Lab Specimen / Collection', roleDefault: 'nursing_attendant' },
  { value: 'order_carryout', label: "Doctor's Order Carry-Out", roleDefault: 'charge_nurse' },
  { value: 'basket_refill_check', label: '24-Hr Med Basket Check / Refill', roleDefault: 'medication_nurse' },
];

const ROLE_CONTEXTS = [
  { value: 'medication_nurse', label: 'Medication Nurse' },
  { value: 'charge_nurse', label: 'Charge Nurse' },
  { value: 'nursing_attendant', label: 'Nursing Attendant (NA)' },
];

export default function AssignedPatients() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [admissions, setAdmissions] = useState([]);
  const [wardScope, setWardScope] = useState('all_ward'); // 'all_ward' | 'assigned'
  const [search, setSearch] = useState('');
  const [sortOption, setSortOption] = useState('recent');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [success, setSuccess] = useState('');

  // Medication view modal state
  const [selectedPatientModal, setSelectedPatientModal] = useState(null);
  const [patientSchedules, setPatientSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);

  // Per-Activity Nursing Log Modal state
  const [activityModalAdm, setActivityModalAdm] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [activitySubmitting, setActivitySubmitting] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [activityForm, setActivityForm] = useState({
    activity_type: 'antibiotic_injection',
    staff_role_context: 'medication_nurse',
    title: '',
    notes: '',
    // Dynamic structured detail fields
    med_name: '',
    route_site: '',
    iv_fluid: 'D5LR 1L',
    iv_rate: '30 gtts/min',
    iv_target_hours: '8',
    bp: '',
    pr: '',
    rr: '',
    temp: '',
    o2_sat: '',
    dar_data: '',
    dar_assessment: '',
    dar_result: '',
    basket_status: 'Sufficient for next 24h',
  });

  // Transfer modal state
  const [transferModal, setTransferModal] = useState({ mode: null, admission: null });

  const fetchAdmissions = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const params =
        wardScope === 'all_ward'
          ? { status: 'active_ward', all_ward: 'true' }
          : { status: 'active_ward', assigned_nurse_id: user?.id };
      const { data } = await api.get('/admissions', { params });
      setAdmissions(data.data || []);
    } catch (err) {
      console.error('Failed to fetch ward admissions:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, wardScope]);

  useEffect(() => {
    if (user?.id) fetchAdmissions();
  }, [user, wardScope, fetchAdmissions]);

  usePortalSync(['admission:created', 'admission:discharged', 'admission:room_transferred', 'admission:external_transferred', 'nursing_activity:created'], () => {
    fetchAdmissions(true);
  });

  async function openPatientMeds(adm) {
    setSelectedPatientModal(adm);
    setLoadingSchedules(true);
    try {
      const res = await api.get(`/schedules/patient/${adm.patient_id}`);
      setPatientSchedules(res.data.data || []);
    } catch (err) {
      console.error('Failed to fetch patient schedules:', err);
      setPatientSchedules([]);
    } finally {
      setLoadingSchedules(false);
    }
  }

  async function openActivityModal(adm) {
    setActivityModalAdm(adm);
    setActivityError('');
    setLoadingActivities(true);
    setActivityForm((prev) => ({
      ...prev,
      title: '',
      notes: '',
      med_name: '',
      route_site: '',
      bp: '',
      pr: '',
      rr: '',
      temp: '',
      o2_sat: '',
      dar_data: '',
      dar_assessment: '',
      dar_result: '',
    }));
    try {
      const res = await api.get('/nursing-activities', { params: { admission_id: adm.id } });
      setActivityLogs(res.data?.data || []);
    } catch (err) {
      setActivityLogs([]);
    } finally {
      setLoadingActivities(false);
    }
  }

  function handleActivityTypeChange(nextType) {
    const meta = ACTIVITY_TYPES.find((t) => t.value === nextType);
    setActivityForm((prev) => ({
      ...prev,
      activity_type: nextType,
      staff_role_context: meta?.roleDefault || prev.staff_role_context,
    }));
  }

  async function handleSubmitActivity(e) {
    e.preventDefault();
    if (!activityModalAdm) return;
    setActivitySubmitting(true);
    setActivityError('');

    const t = activityForm.activity_type;
    let details = {};
    let resolvedTitle = activityForm.title.trim();

    if (t === 'oral_medication' || t === 'antibiotic_injection') {
      details = { medication: activityForm.med_name, route_or_site: activityForm.route_site };
      if (!resolvedTitle) resolvedTitle = activityForm.med_name || (t === 'antibiotic_injection' ? 'Antibiotic / Injection' : 'Oral Medication');
    } else if (t === 'iv_fluid_start' || t === 'iv_fluid_replace') {
      details = {
        fluid: activityForm.iv_fluid,
        rate: activityForm.iv_rate,
        target_hours: activityForm.iv_target_hours,
      };
      if (!resolvedTitle) resolvedTitle = `${activityForm.iv_fluid} (${activityForm.iv_target_hours}h)`;
    } else if (t === 'vital_signs') {
      details = {
        bp: activityForm.bp,
        pr: activityForm.pr,
        rr: activityForm.rr,
        temp: activityForm.temp,
        o2_sat: activityForm.o2_sat,
      };
      if (!resolvedTitle) resolvedTitle = `V/S BP:${activityForm.bp || '-'} T:${activityForm.temp || '-'}`;
    } else if (t === 'dar_note') {
      details = {
        data: activityForm.dar_data,
        assessment: activityForm.dar_assessment,
        result: activityForm.dar_result,
      };
      if (!resolvedTitle) resolvedTitle = 'DAR Nurse Note';
    } else if (t === 'basket_refill_check') {
      details = { basket_status: activityForm.basket_status };
      if (!resolvedTitle) resolvedTitle = `24-Hr Basket: ${activityForm.basket_status}`;
    } else {
      if (!resolvedTitle) resolvedTitle = ACTIVITY_TYPES.find((x) => x.value === t)?.label || t;
    }

    try {
      await api.post('/nursing-activities', {
        admission_id: activityModalAdm.id,
        patient_id: activityModalAdm.patient_id,
        activity_type: t,
        staff_role_context: activityForm.staff_role_context,
        title: resolvedTitle,
        details,
        notes: activityForm.notes || null,
      });

      const res = await api.get('/nursing-activities', { params: { admission_id: activityModalAdm.id } });
      setActivityLogs(res.data?.data || []);
      setSuccess(`Activity logged under ${user?.first_name} ${user?.last_name}.`);
      setTimeout(() => setSuccess(''), 3000);
      setActivityForm((prev) => ({ ...prev, title: '', notes: '', med_name: '', dar_data: '', dar_assessment: '', dar_result: '' }));
    } catch (err) {
      setActivityError(err.response?.data?.message || 'Failed to log nursing activity.');
    } finally {
      setActivitySubmitting(false);
    }
  }

  // Filter & Sort
  const filtered = admissions.filter((adm) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const patientName = `${adm.patient?.first_name || ''} ${adm.patient?.last_name || ''}`.toLowerCase();
    const room = `${adm.room?.room_number || ''} ${adm.bed?.bed_number || ''}`.toLowerCase();
    const doctor = `${adm.doctor?.first_name || ''} ${adm.doctor?.last_name || ''}`.toLowerCase();
    return patientName.includes(q) || room.includes(q) || doctor.includes(q);
  });

  const sortedAndFiltered = [...filtered].sort((a, b) => {
    const nameA = `${a.patient?.first_name || ''} ${a.patient?.last_name || ''}`.toLowerCase();
    const nameB = `${b.patient?.first_name || ''} ${b.patient?.last_name || ''}`.toLowerCase();
    const roomA = a.room?.room_number || '';
    const roomB = b.room?.room_number || '';
    const dateA = new Date(a.admission_date || 0).getTime();
    const dateB = new Date(b.admission_date || 0).getTime();

    switch (sortOption) {
      case 'name-asc': return nameA.localeCompare(nameB);
      case 'name-desc': return nameB.localeCompare(nameA);
      case 'room': return String(roomA).localeCompare(String(roomB), undefined, { numeric: true });
      case 'oldest': return dateA - dateB;
      case 'recent':
      default:
        return dateB - dateA;
    }
  });

  const uniqueRooms = new Set(admissions.map((a) => a.room?.room_number).filter(Boolean)).size;
  const pendingTransferCount = admissions.filter((a) => a.status === 'pending_transfer').length;

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      {success && (
        <div style={{ padding: '12px 16px', background: '#dcfce7', color: '#166534', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>
          {success}
        </div>
      )}

      {/* ── Top Overview Metric Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div className="id-card" style={{ padding: '18px 22px', margin: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 46, height: 46, borderRadius: 12, background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Users size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>
              {wardScope === 'all_ward' ? 'Active Ward Census' : 'Assigned to Me'}
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main, #0f172a)', lineHeight: 1.2 }}>{admissions.length}</div>
            <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Active inpatient stays</div>
          </div>
        </div>

        <div className="id-card" style={{ padding: '18px 22px', margin: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 46, height: 46, borderRadius: 12, background: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <BedDouble size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Occupied Rooms</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main, #0f172a)', lineHeight: 1.2 }}>{uniqueRooms}</div>
            <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Wards with active beds</div>
          </div>
        </div>

        <div className="id-card" style={{ padding: '18px 22px', margin: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 46, height: 46, borderRadius: 12, background: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Ambulance size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Pending Calapan Transfer</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main, #0f172a)', lineHeight: 1.2 }}>{pendingTransferCount}</div>
            <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Awaiting receiving hospital</div>
          </div>
        </div>
      </div>

      {/* ── Main Patients Card ── */}
      <div className="id-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '1 1 auto' }}>
            {/* Ward Scope Switcher */}
            <div style={{ display: 'inline-flex', background: 'rgba(148, 163, 184, 0.14)', padding: 3, borderRadius: 8 }}>
              <button
                type="button"
                onClick={() => setWardScope('all_ward')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: wardScope === 'all_ward' ? '#2563eb' : 'transparent',
                  color: wardScope === 'all_ward' ? '#fff' : '#64748b',
                }}
              >
                All Ward Patients
              </button>
              <button
                type="button"
                onClick={() => setWardScope('assigned')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: wardScope === 'assigned' ? '#2563eb' : 'transparent',
                  color: wardScope === 'assigned' ? '#fff' : '#64748b',
                }}
              >
                Assigned to Me
              </button>
            </div>

            <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Search patient, room, bed, or doctor..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: '100%', padding: '9px 32px 9px 36px', borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)', background: 'var(--search-box-bg, #f8fafc)', fontSize: '0.88rem', boxSizing: 'border-box' }}
              />
            </div>

            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value)}
              style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)', background: 'var(--input-bg, #fff)', fontSize: '0.86rem' }}
            >
              <option value="recent">Newest Admission</option>
              <option value="oldest">Oldest Admission</option>
              <option value="name-asc">Patient (A - Z)</option>
              <option value="room">Room / Ward</option>
            </select>
          </div>

          <button
            onClick={() => fetchAdmissions(true)}
            disabled={refreshing}
            className="action-btn outline"
            style={{ gap: 6, fontSize: '0.84rem' }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="id-table-container">
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>Loading ward patients...</div>
          ) : sortedAndFiltered.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
              No active inpatient admissions found.
            </div>
          ) : (
            <table className="id-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Room &amp; Bed</th>
                  <th>Attending Doctor</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedAndFiltered.map((adm) => {
                  const patientName = `${adm.patient?.first_name || ''} ${adm.patient?.last_name || ''}`.trim() || 'Unnamed';
                  return (
                    <tr key={adm.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--text-main, #0f172a)' }}>{patientName}</div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                          <span>MRN-{String(adm.patient_id).padStart(5, '0')}</span>
                          {adm.oxygen_required && <span style={{ background: '#fee2e2', color: '#dc2626', padding: '1px 5px', borderRadius: 4, fontWeight: 700, fontSize: '0.68rem' }}>O2</span>}
                          {adm.watcher_count > 1 && <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '1px 5px', borderRadius: 4, fontWeight: 600, fontSize: '0.68rem' }}>{adm.watcher_count} Bantay</span>}
                        </div>
                      </td>

                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-main, #0f172a)' }}>
                          {adm.room?.room_number || 'Unassigned'}
                          {adm.bed?.bed_number ? ` • ${adm.bed.bed_number}` : ''}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {adm.room?.is_flexible ? 'Flexible Ward' : adm.room?.room_type?.replace('_', ' ')}
                        </div>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Stethoscope size={14} color="#0284c7" />
                          <span>{adm.doctor ? `Dr. ${adm.doctor.first_name || ''} ${adm.doctor.last_name || ''}`.trim() : 'Not assigned'}</span>
                        </div>
                      </td>

                      <td>
                        <span className={`badge ${adm.status === 'pending_transfer' ? 'error' : 'active'}`}>
                          {adm.status === 'pending_transfer'
                            ? `Pending Transfer (${adm.transfer_destination || 'Calapan'})`
                            : 'Admitted'}
                        </span>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button
                            className="action-btn primary"
                            onClick={() => openActivityModal(adm)}
                            style={{ padding: '5px 10px', fontSize: '0.78rem', background: '#2563eb' }}
                            title="Log Nurse / NA Activity & View Timeline"
                          >
                            <ClipboardPlus size={14} /> Log Activity
                          </button>
                          <button
                            className="action-btn outline"
                            onClick={() => openPatientMeds(adm)}
                            style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                          >
                            <Pill size={14} /> Meds
                          </button>
                          <button
                            className="action-btn outline"
                            onClick={() => setTransferModal({ mode: 'room_transfer', admission: adm })}
                            style={{ padding: '5px 9px', fontSize: '0.78rem' }}
                            title="Transfer Room / Bed"
                          >
                            <ArrowRightLeft size={13} /> Move
                          </button>
                          {adm.status === 'pending_transfer' ? (
                            <button
                              className="action-btn"
                              onClick={() => setTransferModal({ mode: 'external_transfer_confirm', admission: adm })}
                              style={{ padding: '5px 9px', fontSize: '0.78rem', background: '#dc2626', color: '#fff' }}
                            >
                              <Ambulance size={13} /> Confirm Transfer
                            </button>
                          ) : (
                            <button
                              className="action-btn outline"
                              onClick={() => setTransferModal({ mode: 'external_transfer', admission: adm })}
                              style={{ padding: '5px 9px', fontSize: '0.78rem', color: '#d97706' }}
                              title="Refer to External Hospital (Calapan)"
                            >
                              <Ambulance size={13} /> Refer Out
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Per-Activity Nurse & NA Logging + Accountability History Modal ── */}
      {activityModalAdm && (
        <div className="modal-overlay" onClick={() => setActivityModalAdm(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Activity size={18} color="#3b82f6" /> Per-Activity Nursing &amp; NA Log
                </h3>
                <p className="modal-subtitle">
                  {activityModalAdm.patient?.first_name} {activityModalAdm.patient?.last_name} &bull;{' '}
                  {activityModalAdm.room?.room_number}{activityModalAdm.bed ? ` (${activityModalAdm.bed.bed_number})` : ''} &bull;{' '}
                  Logged by: <strong>{user?.first_name} {user?.last_name}</strong>
                </p>
              </div>
              <button type="button" className="modal-close" onClick={() => setActivityModalAdm(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
              {activityError && <div className="modal-alert-error">{activityError}</div>}

              <form onSubmit={handleSubmitActivity} className="modal-subcard" style={{ marginBottom: 20 }}>
                <div className="modal-form-row">
                  <div className="modal-form-group">
                    <label>Activity Type *</label>
                    <select value={activityForm.activity_type} onChange={(e) => handleActivityTypeChange(e.target.value)}>
                      {ACTIVITY_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="modal-form-group">
                    <label>Duty Role *</label>
                    <select value={activityForm.staff_role_context} onChange={(e) => setActivityForm({ ...activityForm, staff_role_context: e.target.value })}>
                      {ROLE_CONTEXTS.map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {(activityForm.activity_type === 'oral_medication' || activityForm.activity_type === 'antibiotic_injection') && (
                  <div className="modal-form-row">
                    <div className="modal-form-group">
                      <label>Medication &amp; Dosage *</label>
                      <input
                        value={activityForm.med_name}
                        onChange={(e) => setActivityForm({ ...activityForm, med_name: e.target.value })}
                        placeholder="e.g. Ceftriaxone 1g IV, Cefuroxime 500mg"
                        required
                      />
                    </div>
                    <div className="modal-form-group">
                      <label>Route / Injection Site</label>
                      <input
                        value={activityForm.route_site}
                        onChange={(e) => setActivityForm({ ...activityForm, route_site: e.target.value })}
                        placeholder="e.g. IV push left arm, Oral after meal"
                      />
                    </div>
                  </div>
                )}

                {(activityForm.activity_type === 'iv_fluid_start' || activityForm.activity_type === 'iv_fluid_replace') && (
                  <div className="modal-form-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                    <div className="modal-form-group">
                      <label>IV Fluid (Swero) *</label>
                      <input value={activityForm.iv_fluid} onChange={(e) => setActivityForm({ ...activityForm, iv_fluid: e.target.value })} placeholder="e.g. D5LR 1L" required />
                    </div>
                    <div className="modal-form-group">
                      <label>Drip Rate</label>
                      <input value={activityForm.iv_rate} onChange={(e) => setActivityForm({ ...activityForm, iv_rate: e.target.value })} placeholder="e.g. 30 gtts/min" />
                    </div>
                    <div className="modal-form-group">
                      <label>Target Duration (Hrs)</label>
                      <input value={activityForm.iv_target_hours} onChange={(e) => setActivityForm({ ...activityForm, iv_target_hours: e.target.value })} placeholder="e.g. 8 or 12" />
                    </div>
                  </div>
                )}

                {activityForm.activity_type === 'vital_signs' && (
                  <div className="modal-form-row" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
                    <div className="modal-form-group"><label>BP</label><input value={activityForm.bp} onChange={(e) => setActivityForm({ ...activityForm, bp: e.target.value })} placeholder="120/80" /></div>
                    <div className="modal-form-group"><label>PR</label><input value={activityForm.pr} onChange={(e) => setActivityForm({ ...activityForm, pr: e.target.value })} placeholder="80" /></div>
                    <div className="modal-form-group"><label>RR</label><input value={activityForm.rr} onChange={(e) => setActivityForm({ ...activityForm, rr: e.target.value })} placeholder="20" /></div>
                    <div className="modal-form-group"><label>Temp °C</label><input value={activityForm.temp} onChange={(e) => setActivityForm({ ...activityForm, temp: e.target.value })} placeholder="36.6" /></div>
                    <div className="modal-form-group"><label>O2 %</label><input value={activityForm.o2_sat} onChange={(e) => setActivityForm({ ...activityForm, o2_sat: e.target.value })} placeholder="98" /></div>
                  </div>
                )}

                {activityForm.activity_type === 'dar_note' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="modal-form-group"><label>D — Data</label><input value={activityForm.dar_data} onChange={(e) => setActivityForm({ ...activityForm, dar_data: e.target.value })} placeholder="Subjective/objective patient data received..." /></div>
                    <div className="modal-form-group"><label>A — Assessment / Action</label><input value={activityForm.dar_assessment} onChange={(e) => setActivityForm({ ...activityForm, dar_assessment: e.target.value })} placeholder="Clinical action / nursing intervention..." /></div>
                    <div className="modal-form-group"><label>R — Result / Response</label><input value={activityForm.dar_result} onChange={(e) => setActivityForm({ ...activityForm, dar_result: e.target.value })} placeholder="Patient response & outcome..." /></div>
                  </div>
                )}

                {activityForm.activity_type === 'basket_refill_check' && (
                  <div className="modal-form-group">
                    <label>24-Hour Basket Status</label>
                    <select value={activityForm.basket_status} onChange={(e) => setActivityForm({ ...activityForm, basket_status: e.target.value })}>
                      <option value="Sufficient for next 24h">Sufficient for next 24h</option>
                      <option value="Refill Prescription Requested">Refill Prescription Requested (Pharmacy)</option>
                      <option value="Bought Outside (PhilHealth OR Issued)">Bought Outside (Official Receipt for PhilHealth Refund)</option>
                    </select>
                  </div>
                )}

                <div className="modal-form-group">
                  <label>Notes / Remarks</label>
                  <input
                    value={activityForm.notes}
                    onChange={(e) => setActivityForm({ ...activityForm, notes: e.target.value })}
                    placeholder="Additional clinical observations or remarks..."
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                  <button type="submit" className="admin-btn-primary" disabled={activitySubmitting}>
                    {activitySubmitting ? 'Saving...' : 'Sign & Record Activity'}
                  </button>
                </div>
              </form>

              {/* Accountability Feed */}
              <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', marginBottom: 10 }}>
                Recorded Nurse &amp; NA Activities ({activityLogs.length})
              </div>
              {loadingActivities ? (
                <div style={{ padding: 20, textAlign: 'center', color: '#64748b' }}>Loading activity log...</div>
              ) : activityLogs.length === 0 ? (
                <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', background: 'var(--search-box-bg, #f8fafc)', borderRadius: 8 }}>
                  No nursing/NA activities logged yet for this admission.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activityLogs.map((log) => (
                    <div
                      key={log.id}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: 'var(--search-box-bg, #f8fafc)',
                        border: '1px solid var(--admin-card-border, #e2e8f0)',
                        fontSize: '0.84rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <strong style={{ color: 'var(--text-main, #0f172a)' }}>
                          {log.title || log.activity_type?.replace(/_/g, ' ')}
                        </strong>
                        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#2563eb' }}>
                          By {log.performedBy?.first_name} {log.performedBy?.last_name} ({log.staff_role_context?.replace('_', ' ')})
                        </span>
                      </div>
                      {log.details && typeof log.details === 'object' && (
                        <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: 4 }}>
                          {Object.entries(log.details)
                            .filter(([, v]) => v)
                            .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
                            .join(' • ')}
                        </div>
                      )}
                      {log.notes && <div style={{ fontSize: '0.78rem', color: '#64748b', fontStyle: 'italic', marginTop: 2 }}>{log.notes}</div>}
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 4 }}>
                        Shift: {log.shift?.toUpperCase()} &bull; {new Date(log.performed_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="admin-btn-secondary" onClick={() => setActivityModalAdm(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Patient Medication Schedules Modal (Shows Exact Nurse per Dose) ── */}
      {selectedPatientModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }} onClick={() => setSelectedPatientModal(null)}>
          <div style={{ background: 'var(--modal-bg, #fff)', color: 'var(--text-main, #0f172a)', borderRadius: 16, width: '100%', maxWidth: 640, maxHeight: '85vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--admin-card-border, #e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  {selectedPatientModal.patient?.first_name} {selectedPatientModal.patient?.last_name}
                </h3>
                <div style={{ color: '#64748b', fontSize: '0.84rem', marginTop: 4 }}>
                  {selectedPatientModal.room?.room_number || 'N/A'}{selectedPatientModal.bed ? ` • ${selectedPatientModal.bed.bed_number}` : ''} &bull; Dr. {selectedPatientModal.doctor?.last_name || 'Staff'}
                </div>
              </div>
              <button onClick={() => setSelectedPatientModal(null)} style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '18px 24px', overflowY: 'auto', flex: 1 }}>
              {loadingSchedules ? (
                <div style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>Loading medication schedules...</div>
              ) : patientSchedules.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 32, color: '#64748b' }}>No medication schedules found.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {patientSchedules.map((s) => (
                    <div key={s.id} style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid var(--admin-card-border, #e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                      <div>
                        <div style={{ fontWeight: 700 }}>{s.prescriptionItem?.medication_name} ({s.prescriptionItem?.dosage})</div>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>
                          Route: {s.prescriptionItem?.route}
                          {s.administeredBy && (
                            <span> &bull; Given by: <strong>{s.administeredBy.first_name} {s.administeredBy.last_name}</strong></span>
                          )}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>{new Date(s.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                        <span className={`badge ${['completed', 'administered'].includes(s.status) ? 'active' : s.status === 'missed' ? 'inactive' : 'pending'}`} style={{ fontSize: '0.72rem' }}>
                          {s.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ padding: '14px 24px', borderTop: '1px solid var(--admin-card-border, #e2e8f0)', display: 'flex', justifyContent: 'space-between' }}>
              <button className="action-btn primary" onClick={() => { setSelectedPatientModal(null); navigate('/nurse/scanner'); }}>
                <QrCode size={15} /> Go to Scanner
              </button>
              <button className="action-btn outline" onClick={() => setSelectedPatientModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Room & External Transfer Modals ── */}
      <TransferModals
        mode={transferModal.mode}
        admission={transferModal.admission}
        onClose={() => setTransferModal({ mode: null, admission: null })}
        onCompleted={(msg) => {
          setSuccess(msg);
          fetchAdmissions(true);
          setTimeout(() => setSuccess(''), 3500);
        }}
      />
    </div>
  );
}
