import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import {
  Search, BedDouble, Users, Pill, QrCode, Clock, Stethoscope, X,
  RefreshCw, CheckCircle, ClipboardPlus, ArrowRightLeft, Ambulance, Activity, FileText
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  isChargeNurseUser,
  isChargeNurseOnlyUser,
  canUseMedicationScanner,
  getDefaultNurseActivityContext,
  getAllowedNurseActivityContexts,
} from '../../utils/nurseRole';
import TransferModals from '../../components/common/TransferModals';

function getCurrentManilaTimeInput() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = parts.find((p) => p.type === 'hour')?.value || '08';
  const m = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${h === '24' ? '00' : h}:${m}`;
}

function format24hTo12h(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

const ACTIVITY_TYPES = [
  { value: 'antibiotic_injection', label: 'Antibiotic / IV / IM Injection', roleDefault: 'medication_nurse' },
  { value: 'basket_refill_check', label: '24-Hr Med Basket Check / Refill', roleDefault: 'medication_nurse' },
  { value: 'iv_fluid_start', label: 'IV Fluid (Swero) Started', roleDefault: 'nursing_attendant' },
  { value: 'iv_fluid_replace', label: 'IV Fluid (Swero) Replaced', roleDefault: 'nursing_attendant' },
  { value: 'vital_signs', label: 'Vital Signs & I/O Monitoring', roleDefault: 'nursing_attendant' },
  { value: 'lab_specimen', label: 'Lab Specimen / Collection', roleDefault: 'nursing_attendant' },
  { value: 'order_carryout', label: "Doctor's Order Carry-Out (Charge Nurse)", roleDefault: 'charge_nurse' },
];

const ROLE_CONTEXTS = [
  { value: 'medication_nurse', label: 'Medication Nurse' },
  { value: 'nursing_attendant', label: 'Nurse Attendant (NA)' },
  { value: 'charge_nurse', label: 'Charge Nurse' },
];

export default function AssignedPatients() {
  const { user } = useAuth();
  const isChargeNurse = isChargeNurseUser(user);
  const isChargeOnly = isChargeNurseOnlyUser(user);
  const canScan = canUseMedicationScanner(user);
  const allowedContexts = getAllowedNurseActivityContexts(user);
  const availableActivityTypes = ACTIVITY_TYPES.filter((t) => allowedContexts.includes(t.roleDefault));
  const availableRoleContexts = ROLE_CONTEXTS.filter((r) => allowedContexts.includes(r.value));
  const navigate = useNavigate();
  const [admissions, setAdmissions] = useState([]);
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
  const [activitySubmitting, setActivitySubmitting] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [activityForm, setActivityForm] = useState({
    activity_type: availableActivityTypes[0]?.value || (isChargeOnly ? 'order_carryout' : 'antibiotic_injection'),
    staff_role_context: availableActivityTypes[0]?.roleDefault || getDefaultNurseActivityContext(user),
    title: '',
    notes: '',
    // Dynamic structured detail fields (aligned to RUR paper forms)
    med_name: '',
    route_site: '',
    iv_bottle_no: '',
    iv_fluid: 'D5LR 1L',
    iv_volume: '1000 mL',
    iv_rate: '30 gtts/min',
    iv_target_hours: '8',
    iv_time_started: getCurrentManilaTimeInput(),
    iv_time_consumed: '',
    iv_time_consumed_unit: 'hr',
    bp: '',
    pr: '',
    rr: '',
    temp: '',
    o2_sat: '',
    weight: '',
    diet: '',
    intake_oral: '',
    intake_iv: '',
    output_urine: '',
    output_stool: '',
    output_emesis: '',
    basket_status: 'Sufficient for next 24h',
  });

  // Transfer modal state
  const [transferModal, setTransferModal] = useState({ mode: null, admission: null });

  const fetchAdmissions = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const { data } = await api.get('/admissions', { params: { status: 'active_ward', all_ward: 'true' } });
      setAdmissions(data.data || []);
    } catch (err) {
      console.error('Failed to fetch ward admissions:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (user?.id) fetchAdmissions();
  }, [user, fetchAdmissions]);

  usePortalSync(['admission:created', 'admission:discharged', 'admission:updated', 'admission:room_transferred', 'admission:external_transferred', 'nursing_activity:created'], () => {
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

  function openActivityModal(adm) {
    setActivityModalAdm(adm);
    setActivityError('');
    const defaultType = availableActivityTypes[0]?.value || '';
    const defaultRole = availableActivityTypes[0]?.roleDefault || availableRoleContexts[0]?.value || getDefaultNurseActivityContext(user);
    setActivityForm((prev) => ({
      ...prev,
      activity_type: defaultType,
      staff_role_context: defaultRole,
      title: '',
      notes: '',
      med_name: '',
      route_site: '',
      iv_bottle_no: '',
      iv_time_started: getCurrentManilaTimeInput(),
      iv_time_consumed: '',
      iv_time_consumed_unit: 'hr',
      bp: '',
      pr: '',
      rr: '',
      temp: '',
      o2_sat: '',
      weight: '',
      diet: '',
      intake_oral: '',
      intake_iv: '',
      output_urine: '',
      output_stool: '',
      output_emesis: '',
    }));
  }

  function handleActivityTypeChange(nextType) {
    const meta = availableActivityTypes.find((t) => t.value === nextType);
    const defaultRole = meta?.roleDefault;
    const resolvedRole = (defaultRole && allowedContexts.includes(defaultRole))
      ? defaultRole
      : (availableRoleContexts[0]?.value || getDefaultNurseActivityContext(user));
    setActivityForm((prev) => ({
      ...prev,
      activity_type: nextType,
      staff_role_context: resolvedRole,
    }));
  }

  function handleRoleContextChange(nextRoleCtx) {
    const currentMeta = availableActivityTypes.find((t) => t.value === activityForm.activity_type);
    const nextType = (currentMeta && currentMeta.roleDefault === nextRoleCtx)
      ? currentMeta.value
      : (availableActivityTypes.find((t) => t.roleDefault === nextRoleCtx)?.value || activityForm.activity_type);
    setActivityForm((prev) => ({
      ...prev,
      staff_role_context: nextRoleCtx,
      activity_type: nextType,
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

    if (t === 'antibiotic_injection') {
      details = { medication: activityForm.med_name, route_or_site: activityForm.route_site };
      if (!resolvedTitle) resolvedTitle = activityForm.med_name || 'Antibiotic / Injection';
    } else if (t === 'iv_fluid_start' || t === 'iv_fluid_replace') {
      details = {
        bottle_no: activityForm.iv_bottle_no,
        fluid: activityForm.iv_fluid,
        volume: activityForm.iv_volume,
        rate: activityForm.iv_rate,
        target_hours: activityForm.iv_target_hours,
        time_started: format24hTo12h(activityForm.iv_time_started),
        time_consumed: activityForm.iv_time_consumed
          ? `${activityForm.iv_time_consumed} ${activityForm.iv_time_consumed_unit || 'hr'}`
          : '',
      };
      if (!resolvedTitle) {
        resolvedTitle = `${activityForm.iv_bottle_no ? `Bot. #${activityForm.iv_bottle_no} ` : ''}${activityForm.iv_fluid} (${activityForm.iv_target_hours}h)`;
      }
    } else if (t === 'vital_signs') {
      details = {
        bp: activityForm.bp,
        pr: activityForm.pr,
        rr: activityForm.rr,
        temp: activityForm.temp,
        o2_sat: activityForm.o2_sat,
        weight: activityForm.weight,
        diet: activityForm.diet,
        intake_oral: activityForm.intake_oral,
        intake_iv: activityForm.intake_iv,
        output_urine: activityForm.output_urine,
        output_stool: activityForm.output_stool,
        output_emesis: activityForm.output_emesis,
      };
      if (!resolvedTitle) resolvedTitle = `V/S BP:${activityForm.bp || '-'} T:${activityForm.temp || '-'}`;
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

      setActivityModalAdm(null);
      setSuccess(`Activity logged under ${user?.first_name} ${user?.last_name}.`);
      setTimeout(() => setSuccess(''), 3000);
      setActivityForm((prev) => ({ ...prev, title: '', notes: '', med_name: '' }));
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
        <div className="id-card hover-card" style={{ padding: '18px 22px', margin: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="stat-card-icon-box" style={{ background: 'rgba(14, 165, 233, 0.15)', color: '#38bdf8' }}>
            <Users size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--admin-text-muted, #64748b)', fontWeight: 600 }}>
              Active Ward Census
            </div>
            <div className="stat-card-value" style={{ color: 'var(--admin-text, #0f172a)' }}>{admissions.length}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--admin-text-muted, #94a3b8)' }}>Active inpatient stays</div>
          </div>
        </div>

        <div className="id-card hover-card" style={{ padding: '18px 22px', margin: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="stat-card-icon-box" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
            <BedDouble size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--admin-text-muted, #64748b)', fontWeight: 600 }}>Occupied Rooms</div>
            <div className="stat-card-value" style={{ color: 'var(--admin-text, #0f172a)' }}>{uniqueRooms}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--admin-text-muted, #94a3b8)' }}>Wards with active beds</div>
          </div>
        </div>

        <div className="id-card hover-card" style={{ padding: '18px 22px', margin: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="stat-card-icon-box" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
            <Ambulance size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--admin-text-muted, #64748b)', fontWeight: 600 }}>Pending Calapan Transfer</div>
            <div className="stat-card-value" style={{ color: 'var(--admin-text, #0f172a)' }}>{pendingTransferCount}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--admin-text-muted, #94a3b8)' }}>Awaiting receiving hospital</div>
          </div>
        </div>
      </div>

      {/* ── Main Patients Card ── */}
      <div className="id-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '1 1 auto' }}>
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
                            title="Record a Nursing or NA Activity"
                          >
                            <ClipboardPlus size={14} /> Log Activity
                          </button>
                          <button
                            className="action-btn outline"
                            onClick={() => navigate(`/nurse/patients/${adm.id}/logs`)}
                            style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                            title="View Detailed Activity Logs by Category"
                          >
                            <FileText size={14} /> View Logs
                          </button>
                          <button
                            className="action-btn outline"
                            onClick={() => openPatientMeds(adm)}
                            style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                          >
                            <Pill size={14} /> Meds
                          </button>
                          {isChargeNurse && (
                            <>
                              <button
                                className="action-btn outline"
                                onClick={() => setTransferModal({ mode: 'room_transfer', admission: adm })}
                                style={{ padding: '5px 9px', fontSize: '0.78rem' }}
                                title="Transfer Room / Bed (Charge Nurse)"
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
                                  title="Refer to External Hospital (Charge Nurse)"
                                >
                                  <Ambulance size={13} /> Refer Out
                                </button>
                              )}
                            </>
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

              {availableActivityTypes.length === 0 ? (
                <div className="modal-subcard" style={{ marginBottom: 20, textAlign: 'center', padding: '18px 16px' }}>
                  <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: 'var(--admin-text-muted, #64748b)' }}>
                    You are currently <strong>Off Duty</strong>. Activate your shift duty and select your role(s) in My Duty Schedule to log nursing activities.
                  </p>
                  <button
                    type="button"
                    className="admin-btn-primary"
                    onClick={() => {
                      setActivityModalAdm(null);
                      navigate('/nurse/schedule');
                    }}
                  >
                    Go to My Duty Schedule
                  </button>
                </div>
              ) : (
              <form onSubmit={handleSubmitActivity} className="modal-subcard" style={{ marginBottom: 20 }}>
                <div className="modal-form-row">
                  <div className="modal-form-group">
                    <label>Activity Type *</label>
                    <select value={activityForm.activity_type} onChange={(e) => handleActivityTypeChange(e.target.value)}>
                      {availableActivityTypes.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="modal-form-group">
                    <label>Duty Role *</label>
                    <select value={activityForm.staff_role_context} onChange={(e) => handleRoleContextChange(e.target.value)}>
                      {availableRoleContexts.map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {activityForm.activity_type === 'antibiotic_injection' && (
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="modal-form-row" style={{ gridTemplateColumns: '1fr 2fr 1fr' }}>
                      <div className="modal-form-group">
                        <label>Bot. No.</label>
                        <input value={activityForm.iv_bottle_no} onChange={(e) => setActivityForm({ ...activityForm, iv_bottle_no: e.target.value })} placeholder="e.g. 1" />
                      </div>
                      <div className="modal-form-group">
                        <label>Kind of Solution *</label>
                        <input value={activityForm.iv_fluid} onChange={(e) => setActivityForm({ ...activityForm, iv_fluid: e.target.value })} placeholder="e.g. D5LR 1L" required />
                      </div>
                      <div className="modal-form-group">
                        <label>Vol.</label>
                        <input value={activityForm.iv_volume} onChange={(e) => setActivityForm({ ...activityForm, iv_volume: e.target.value })} placeholder="e.g. 1000 mL" />
                      </div>
                    </div>
                    <div className="modal-form-row" style={{ gridTemplateColumns: '1fr 0.9fr 1.15fr 1.35fr' }}>
                      <div className="modal-form-group">
                        <label>Gtts / Rate</label>
                        <input value={activityForm.iv_rate} onChange={(e) => setActivityForm({ ...activityForm, iv_rate: e.target.value })} placeholder="e.g. 30 gtts/min" />
                      </div>
                      <div className="modal-form-group">
                        <label>Duration (Hrs)</label>
                        <input value={activityForm.iv_target_hours} onChange={(e) => setActivityForm({ ...activityForm, iv_target_hours: e.target.value })} placeholder="e.g. 8" />
                      </div>
                      <div className="modal-form-group">
                        <label>Time Started</label>
                        <input
                          type="time"
                          value={activityForm.iv_time_started}
                          onChange={(e) => setActivityForm({ ...activityForm, iv_time_started: e.target.value })}
                        />
                      </div>
                      <div className="modal-form-group">
                        <label>Time Consumed</label>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={activityForm.iv_time_consumed}
                            onChange={(e) => setActivityForm({ ...activityForm, iv_time_consumed: e.target.value })}
                            placeholder="0"
                            style={{ flex: 1, minWidth: 0 }}
                          />
                          <select
                            value={activityForm.iv_time_consumed_unit}
                            onChange={(e) => setActivityForm({ ...activityForm, iv_time_consumed_unit: e.target.value })}
                            style={{ width: 82, flexShrink: 0 }}
                          >
                            <option value="hr">hr</option>
                            <option value="mins">mins</option>
                            <option value="secs">secs</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activityForm.activity_type === 'vital_signs' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="modal-form-row" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
                      <div className="modal-form-group"><label>BP</label><input value={activityForm.bp} onChange={(e) => setActivityForm({ ...activityForm, bp: e.target.value })} placeholder="120/80" /></div>
                      <div className="modal-form-group"><label>PR</label><input value={activityForm.pr} onChange={(e) => setActivityForm({ ...activityForm, pr: e.target.value })} placeholder="80" /></div>
                      <div className="modal-form-group"><label>RR</label><input value={activityForm.rr} onChange={(e) => setActivityForm({ ...activityForm, rr: e.target.value })} placeholder="20" /></div>
                      <div className="modal-form-group"><label>Temp °C</label><input value={activityForm.temp} onChange={(e) => setActivityForm({ ...activityForm, temp: e.target.value })} placeholder="36.6" /></div>
                      <div className="modal-form-group"><label>O2 Sat %</label><input value={activityForm.o2_sat} onChange={(e) => setActivityForm({ ...activityForm, o2_sat: e.target.value })} placeholder="98" /></div>
                    </div>
                    <div className="modal-form-row" style={{ gridTemplateColumns: '1fr 2fr' }}>
                      <div className="modal-form-group"><label>Weight (kg)</label><input value={activityForm.weight} onChange={(e) => setActivityForm({ ...activityForm, weight: e.target.value })} placeholder="e.g. 60" /></div>
                      <div className="modal-form-group"><label>Diet (Type)</label><input value={activityForm.diet} onChange={(e) => setActivityForm({ ...activityForm, diet: e.target.value })} placeholder="e.g. Low Salt / Low Fat, Soft Diet" /></div>
                    </div>
                    <div className="modal-form-row" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
                      <div className="modal-form-group"><label>Intake: Oral</label><input value={activityForm.intake_oral} onChange={(e) => setActivityForm({ ...activityForm, intake_oral: e.target.value })} placeholder="mL" /></div>
                      <div className="modal-form-group"><label>Intake: IV</label><input value={activityForm.intake_iv} onChange={(e) => setActivityForm({ ...activityForm, intake_iv: e.target.value })} placeholder="mL" /></div>
                      <div className="modal-form-group"><label>Output: Urine</label><input value={activityForm.output_urine} onChange={(e) => setActivityForm({ ...activityForm, output_urine: e.target.value })} placeholder="mL / freq" /></div>
                      <div className="modal-form-group"><label>Output: Stool</label><input value={activityForm.output_stool} onChange={(e) => setActivityForm({ ...activityForm, output_stool: e.target.value })} placeholder="freq / amt" /></div>
                      <div className="modal-form-group"><label>Output: Emesis</label><input value={activityForm.output_emesis} onChange={(e) => setActivityForm({ ...activityForm, output_emesis: e.target.value })} placeholder="mL" /></div>
                    </div>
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
              )}
            </div>

            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="action-btn outline"
                onClick={() => {
                  const id = activityModalAdm.id;
                  setActivityModalAdm(null);
                  navigate(`/nurse/patients/${id}/logs`);
                }}
                style={{ gap: 6, fontSize: '0.84rem' }}
              >
                <FileText size={14} /> View Patient Logs
              </button>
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

            <div style={{ padding: '14px 24px', borderTop: '1px solid var(--admin-card-border, #e2e8f0)', display: 'flex', justifyContent: canScan ? 'space-between' : 'flex-end' }}>
              {canScan && (
                <button className="action-btn primary" onClick={() => { setSelectedPatientModal(null); navigate('/nurse/scanner'); }}>
                  <QrCode size={15} /> Go to Scanner
                </button>
              )}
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
