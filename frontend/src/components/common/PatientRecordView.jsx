import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import api from '../../services/api';
import { useRealtimeSync } from '../../contexts/RealtimeSyncContext';
import {
  ArrowLeft, User, Stethoscope, Bed, Pill,
  FileText, Syringe, QrCode, Clock, Activity, ClipboardList,
  ShieldCheck, Phone, Users, X, Lock, Eye, Calendar
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import Pagination from './Pagination';
import {
  calculateAgeFromDob,
  formatDoctorName,
  formatStaffName,
  formatDateTime,
  formatDateOnly,
  toManilaYmd,
  getConsultationReferenceDate,
  formatPatientTypeLabel,
  formatConsultationType,
  formatConsultationStatus,
  formatMedicationFrequency,
  getVitalMetrics,
  hasPopulatedObjectData,
} from '../../utils/patientRecordHelpers';
import {
  formatContraptionsSummary,
  computeDaysInHospital,
  OUT_CLEARANCE_DEPARTMENTS,
  IN_EQUIPMENT_ITEMS,
  openAdmissionSlipPrint,
  openDischargeDocumentsPrint,
} from '../../utils/hospitalFormPrints';
import '../../styles/patient-record.css';

const ACTIVITY_LABELS = {
  oral_medication: 'Oral Medication',
  antibiotic_injection: 'Antibiotic / Injection',
  basket_refill_check: '24-Hr Med Basket',
  iv_fluid_start: 'IV Fluid Started',
  iv_fluid_replace: 'IV Fluid Replaced',
  vital_signs: 'Vital Signs & I/O',
  lab_specimen: 'Lab Specimen',
  order_carryout: "Doctor's Order Carry-Out",
  dar_note: "Nurse's Note (DAR)",
  shift_endorsement: 'Shift Endorsement',
};

const ROLE_CONTEXT_LABELS = {
  charge_nurse: 'Charge Nurse',
  medication_nurse: 'Medication Nurse',
  nursing_attendant: 'Nurse Attendant',
  doctor: 'Doctor',
  other: 'Staff',
};

function renderActivitySummary(act) {
  const d = act.details && typeof act.details === 'object' ? act.details : {};
  const parts = [];

  if (act.activity_type === 'vital_signs') {
    const vitals = [
      d.bp && `BP ${d.bp}`,
      d.pr && `PR ${d.pr}`,
      d.rr && `RR ${d.rr}`,
      d.temp && `Temp ${d.temp}°C`,
      d.o2_sat && `O2 ${d.o2_sat}%`,
      d.weight && `Wt ${d.weight}kg`,
      d.diet && `Diet: ${d.diet}`,
    ].filter(Boolean);
    if (vitals.length) parts.push(vitals.join(' | '));
    const io = [
      d.intake_oral && `Oral: ${d.intake_oral}`,
      d.intake_iv && `IV: ${d.intake_iv}`,
      d.output_urine && `Urine: ${d.output_urine}`,
      d.output_stool && `Stool: ${d.output_stool}`,
      d.output_emesis && `Emesis: ${d.output_emesis}`,
    ].filter(Boolean);
    if (io.length) parts.push(`I/O: ${io.join(' • ')}`);
  } else if (act.activity_type === 'iv_fluid_start' || act.activity_type === 'iv_fluid_replace') {
    const iv = [
      d.bottle_no && `Bot #${d.bottle_no}`,
      (d.fluid || d.iv_fluid) && (d.fluid || d.iv_fluid),
      d.volume && `${d.volume}`,
      (d.rate || d.drip_rate) && `${d.rate || d.drip_rate}`,
      (d.target_hours || d.duration) && `Duration: ${d.target_hours || d.duration}`,
      d.time_started && `Started: ${d.time_started}`,
      d.time_consumed && `Consumed: ${d.time_consumed}`,
    ].filter(Boolean);
    if (iv.length) parts.push(iv.join(' • '));
  } else if (act.activity_type === 'oral_medication' || act.activity_type === 'antibiotic_injection') {
    if (d.medication || d.medication_name) parts.push(d.medication || d.medication_name);
    if (d.dosage) parts.push(d.dosage);
    if (d.route_or_site || d.route || d.site) parts.push(`Route/Site: ${d.route_or_site || d.route || d.site}`);
    if (d.verified_via || d.qr_code) parts.push(`Verified: ${d.verified_via || d.qr_code}`);
  } else if (act.activity_type === 'basket_refill_check') {
    if (d.basket_status) parts.push(`Basket Status: ${d.basket_status}`);
  } else if (act.activity_type === 'dar_note' || act.activity_type === 'shift_endorsement') {
    if (d.data) parts.push(`D: ${d.data}`);
    if (d.assessment || d.action) parts.push(`A: ${d.assessment || d.action}`);
    if (d.result || d.response) parts.push(`R: ${d.result || d.response}`);
    if (act.activity_type === 'shift_endorsement') {
      if (d.endorsed_to_shift) parts.push(`To: ${d.endorsed_to_shift}`);
      if (d.census_count !== undefined) parts.push(`Census: ${d.census_count}`);
    }
  } else {
    Object.entries(d).forEach(([k, v]) => {
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        parts.push(`${k.replace(/_/g, ' ')}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
      }
    });
  }

  if (act.notes) parts.push(`Remarks: ${act.notes}`);
  return parts.join(' — ') || act.title || '—';
}

function ReadOnlyField({ label, value, spanFull = false, multiline = false, rows = 2 }) {
  const displayVal = value !== null && value !== undefined && String(value).trim() !== '' ? String(value) : '—';
  return (
    <div className={`pr-ro-field${spanFull ? ' span-full' : ''}`}>
      <label className="pr-ro-label">{label}</label>
      {multiline ? (
        <textarea className="pr-ro-textarea" rows={rows} value={displayVal} readOnly disabled />
      ) : (
        <input type="text" className="pr-ro-input" value={displayVal} readOnly disabled />
      )}
    </div>
  );
}

function FieldBox({ label, value, spanFull = false }) {
  return (
    <div className={`pr-field-box${spanFull ? ' span-full' : ''}`}>
      <span className="pr-field-label">{label}</span>
      <p className="pr-field-value">{value || '—'}</p>
    </div>
  );
}

function DateFilterControl({ value, onChange, ariaLabel }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <Calendar size={15} style={{ color: 'var(--admin-text-muted, #64748b)' }} />
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        style={{
          padding: '6px 10px',
          borderRadius: 8,
          border: '1px solid var(--admin-card-border, #e2e8f0)',
          background: 'var(--search-box-bg, #f8fafc)',
          color: 'var(--admin-text, #0f172a)',
          fontSize: '0.82rem',
        }}
      />
      {value && (
        <button
          type="button"
          className="action-btn outline"
          onClick={() => onChange('')}
          style={{ padding: '6px 10px', fontSize: '0.78rem' }}
        >
          Clear
        </button>
      )}
    </div>
  );
}

export default function PatientRecordView({
  basePath = '/doctor',
  backPath = '/doctor/patients',
  backLabel = 'Back to Patients',
  showNewConsultation = false,
  showQrBindings = false,
}) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { on, off } = useRealtimeSync();

  const initialTab = searchParams.get('tab') || location.state?.tab || 'timeline';
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const [loading, setLoading] = useState(true);
  const [creatingConsult, setCreatingConsult] = useState(false);
  const [showStartConsultModal, setShowStartConsultModal] = useState(false);
  const [startConsultNotes, setStartConsultNotes] = useState('');
  const [patient, setPatient] = useState(null);
  const [consultations, setConsultations] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [nursingActivities, setNursingActivities] = useState([]);
  const [qrCodes, setQrCodes] = useState([]);
  const [summaryModalConsultation, setSummaryModalConsultation] = useState(null);
  const [summaryModalAdmission, setSummaryModalAdmission] = useState(null);
  const [summaryModalPrescription, setSummaryModalPrescription] = useState(null);
  const [summaryModalDischarge, setSummaryModalDischarge] = useState(null);

  const fetchAllData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const requests = [
        api.get(`/patients/${id}`),
        api.get('/consultations', { params: { patient_id: id, include_opd: 'true' } }),
        api.get('/admissions', { params: { patient_id: id } }),
        api.get('/prescriptions', { params: { patient_id: id } }),
        api.get(`/schedules/patient/${id}`),
        api.get('/nursing-activities', { params: { patient_id: id } }),
      ];
      if (showQrBindings) {
        requests.push(api.get(`/qr-codes/patient/${id}`));
      }

      const results = await Promise.all(requests);
      setPatient(results[0].data.data);
      setConsultations(results[1].data.data || []);
      setAdmissions(results[2].data.data || []);
      setPrescriptions(results[3].data.data || []);
      setSchedules(results[4].data.data || []);
      setNursingActivities(results[5].data.data || []);
      if (showQrBindings) {
        setQrCodes(results[6]?.data?.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch patient record data:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id, showQrBindings]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  useEffect(() => {
    const handleSync = () => fetchAllData({ silent: true });
    const events = [
      'consultation:created',
      'consultation:updated',
      'admission:created',
      'admission:updated',
      'prescription:created',
      'schedule:updated',
      'nursing_activity:created',
      'qr:bound',
    ];
    events.forEach((ev) => on(ev, handleSync));
    return () => {
      events.forEach((ev) => off(ev, handleSync));
    };
  }, [on, off, fetchAllData]);

  const activeAdmission = useMemo(
    () => admissions.find((a) => a.status === 'admitted' || a.status === 'pending_transfer') || null,
    [admissions]
  );

  const tabs = [
    { id: 'info', label: 'Patient Info', icon: <User size={17} /> },
    { id: 'consultations', label: `Consultations (${consultations.length})`, icon: <Stethoscope size={17} /> },
    { id: 'admissions', label: `Confinements (${admissions.length})`, icon: <Bed size={17} /> },
    { id: 'prescriptions', label: `Prescriptions (${prescriptions.length})`, icon: <FileText size={17} /> },
    { id: 'medications', label: 'Medications', icon: <Pill size={17} /> },
    { id: 'administrations', label: `Medication Administrations (${schedules.length})`, icon: <Syringe size={17} /> },
    { id: 'nursing_care', label: `Nursing & NA Care (${nursingActivities.length})`, icon: <ClipboardList size={17} /> },
    { id: 'discharges', label: 'Discharges', icon: <Activity size={17} /> },
    ...(showQrBindings ? [{ id: 'qrcodes', label: `QR Bindings (${qrCodes.length})`, icon: <QrCode size={17} /> }] : []),
    { id: 'timeline', label: 'Timeline', icon: <Clock size={17} /> },
  ];

  const upcomingScheduledConsultation = useMemo(
    () => consultations.find((c) => c.status === 'waiting' && c.scheduled_time && toManilaYmd(c.scheduled_time) > toManilaYmd(new Date())) || null,
    [consultations]
  );

  const existingActiveConsultation = useMemo(
    () => consultations.find((c) =>
      c.status === 'in_session' ||
      (c.status === 'waiting' && (!c.scheduled_time || toManilaYmd(c.scheduled_time) <= toManilaYmd(new Date())))
    ) || null,
    [consultations]
  );

  function handleStartConsultationClick() {
    if (!patient || creatingConsult) return;
    if (existingActiveConsultation) {
      navigate(`${basePath}/consultations`);
      return;
    }
    setStartConsultNotes('');
    setShowStartConsultModal(true);
  }

  async function confirmStartConsultation(e) {
    e.preventDefault();
    if (!patient || creatingConsult) return;
    setCreatingConsult(true);
    try {
      const payload = {
        patient_id: patient.id,
        doctor_id: user.id,
        admission_id: activeAdmission?.id || null,
        consultation_type: activeAdmission ? 'inpatient_followup' : 'inpatient_initial',
        start_now: true,
        notes: startConsultNotes.trim() || (upcomingScheduledConsultation
          ? 'Emergency / early consultation started by doctor (scheduled round invalidated).'
          : 'Consultation started by doctor.'),
      };
      await api.post('/consultations', payload);
      setShowStartConsultModal(false);
      navigate(`${basePath}/consultations`);
    } catch (err) {
      alert('Failed to start consultation: ' + (err.response?.data?.message || err.message));
    } finally {
      setCreatingConsult(false);
    }
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--admin-text-muted, #64748b)' }}>Loading Comprehensive Patient Record...</p>
      </div>
    );
  }

  if (!patient) {
    return (
      <div style={{ padding: 24 }}>
        <button className="action-btn outline" onClick={() => navigate(-1)}><ArrowLeft size={16} /> Back</button>
        <div className="pr-content-card" style={{ marginTop: 24, padding: 32, textAlign: 'center' }}>
          <h3>Patient Not Found</h3>
        </div>
      </div>
    );
  }

  const activeLocation = activeAdmission
    ? `${activeAdmission.room?.room_number || activeAdmission.source_ward || 'Ward'}${activeAdmission.bed?.bed_number ? ` • ${activeAdmission.bed.bed_number}` : ''}`
    : null;

  const timelineLetter = showQrBindings ? 'J' : 'I';

  return (
    <div className="patient-record-container">
      {/* Patient Header Card */}
      <div className="pr-header-card">
        <div className="pr-header">
          <div className="pr-header-left">
            <button className="pr-back-icon" onClick={() => navigate(backPath)} title={backLabel}>
              <ArrowLeft size={18} />
            </button>
            <div className="pr-avatar-initials">
              {patient.first_name?.[0] || ''}{patient.last_name?.[0] || ''}
            </div>
            <div>
              <h2 className="pr-patient-name">{patient.first_name} {patient.last_name}</h2>
              <div className="pr-patient-meta">
                <span className="pr-meta-chip">ID: #{patient.id}</span>
                <span className="dot">•</span>
                <span>{calculateAgeFromDob(patient.date_of_birth, patient.age)}</span>
                <span className="dot">•</span>
                <span style={{ textTransform: 'capitalize' }}>{patient.gender || '—'}</span>
                {patient.civil_status && (
                  <>
                    <span className="dot">•</span>
                    <span style={{ textTransform: 'capitalize' }}>{patient.civil_status}</span>
                  </>
                )}
                {patient.patient_type && patient.patient_type !== 'none' && (
                  <>
                    <span className="dot">•</span>
                    <span className="pr-type-badge">
                      {formatPatientTypeLabel(patient.patient_type)}
                    </span>
                  </>
                )}
                {activeLocation && (
                  <>
                    <span className="dot">•</span>
                    <span>{activeLocation}</span>
                  </>
                )}
              </div>
            </div>
          </div>
          {showNewConsultation && (
            <div className="pr-header-right" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <button className="action-btn primary" disabled={creatingConsult} onClick={handleStartConsultationClick}>
                <Stethoscope size={16} />
                {creatingConsult ? 'Starting...' : 'Start Consultation'}
              </button>
            </div>
          )}
        </div>

        {/* Top Horizontal Tab Navigation Strip */}
        <div className="pr-tabs-bar">
          <div
            className="pr-tabs-scroll"
            onWheel={(e) => {
              if (e.deltaY !== 0) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                className={`pr-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
                title={tab.label}
                aria-label={tab.label}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Full-Width Content Area */}
      <main className="pr-content-full">
        <div className="pr-content-card">
          {activeTab === 'info' && <TabInformation patient={patient} activeLocation={activeLocation} />}
          {activeTab === 'consultations' && (
            <TabConsultations
              consultations={consultations}
              onOpenSummaryModal={(c) => setSummaryModalConsultation(c)}
            />
          )}
          {activeTab === 'admissions' && (
            <TabAdmissions
              admissions={admissions}
              onOpenViewModal={(a) => setSummaryModalAdmission(a)}
            />
          )}
          {activeTab === 'prescriptions' && (
            <TabPrescriptions
              prescriptions={prescriptions}
              onOpenViewModal={(p) => setSummaryModalPrescription(p)}
            />
          )}
          {activeTab === 'medications' && <TabMedications prescriptions={prescriptions} />}
          {activeTab === 'administrations' && <TabAdministrations schedules={schedules} />}
          {activeTab === 'nursing_care' && <TabNursingCareLogs nursingActivities={nursingActivities} />}
          {activeTab === 'discharges' && (
            <TabDischarges
              admissions={admissions}
              onOpenViewModal={(d) => setSummaryModalDischarge(d)}
            />
          )}
          {showQrBindings && activeTab === 'qrcodes' && <TabQrCodes qrCodes={qrCodes} />}
          {activeTab === 'timeline' && (
            <TabTimeline
              sectionLetter={timelineLetter}
              consultations={consultations}
              admissions={admissions}
              prescriptions={prescriptions}
              schedules={schedules}
              nursingActivities={nursingActivities}
            />
          )}
        </div>
      </main>

      {summaryModalConsultation && (
        <ConsultationSummaryModal
          consultation={summaryModalConsultation}
          patient={patient}
          onClose={() => setSummaryModalConsultation(null)}
          onViewFullCharting={(consultation) => {
            setSummaryModalConsultation(null);
            navigate(`${basePath}/patients/${patient.id}/consultations/${consultation.id}`);
          }}
        />
      )}

      {summaryModalAdmission && (
        <ConfinementSummaryModal
          admission={summaryModalAdmission}
          patient={patient}
          consultations={consultations}
          prescriptions={prescriptions}
          onClose={() => setSummaryModalAdmission(null)}
        />
      )}

      {summaryModalPrescription && (
        <PrescriptionSummaryModal
          prescription={summaryModalPrescription}
          patient={patient}
          onClose={() => setSummaryModalPrescription(null)}
        />
      )}

      {summaryModalDischarge && (
        <DischargeSummaryModal
          record={summaryModalDischarge}
          patient={patient}
          prescriptions={prescriptions}
          qrCodes={qrCodes}
          onClose={() => setSummaryModalDischarge(null)}
        />
      )}

      {showStartConsultModal && (
        <div className="pr-modal-overlay" onClick={() => !creatingConsult && setShowStartConsultModal(false)}>
          <div className="pr-modal-dialog" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="pr-modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.12rem' }}>Start Consultation</h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted, #64748b)', marginTop: 4 }}>
                  <strong>{patient.first_name} {patient.last_name}</strong>{activeLocation ? ` • ${activeLocation}` : ''}
                </div>
              </div>
              <button type="button" className="action-btn outline" disabled={creatingConsult} onClick={() => setShowStartConsultModal(false)} style={{ padding: '6px 10px' }} aria-label="Close Modal">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={confirmStartConsultation}>
              <div className="pr-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {upcomingScheduledConsultation ? (
                  <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)', color: '#f59e0b', fontSize: '0.88rem', lineHeight: 1.5 }}>
                    <strong>Scheduled Consultation Notice:</strong> Consultation #{String(upcomingScheduledConsultation.id).padStart(4, '0')} is scheduled for <strong>{formatDateOnly(upcomingScheduledConsultation.scheduled_time)}</strong>. Starting this consultation early (e.g. emergency or urgent reassessment) will <strong>invalidate that scheduled consultation</strong> and record this ongoing session instead.
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--admin-text-muted, #64748b)', lineHeight: 1.5 }}>
                    Start an active, ongoing consultation session for this patient now? It will open immediately in your Consultation Queue.
                  </p>
                )}
                <div className="pr-ro-field">
                  <label className="pr-ro-label">Reason / Clinical Note (Optional)</label>
                  <textarea
                    rows={3}
                    value={startConsultNotes}
                    onChange={(e) => setStartConsultNotes(e.target.value)}
                    placeholder="e.g. Emergency reassessment, sudden BP elevation, acute complaint..."
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--admin-card-border, #334155)',
                      background: 'var(--search-box-bg, #0f172a)',
                      color: 'var(--admin-text, #f8fafc)',
                      fontSize: '0.9rem',
                      fontFamily: 'inherit',
                    }}
                  />
                </div>
              </div>
              <div className="pr-modal-footer">
                <button type="button" className="action-btn outline" disabled={creatingConsult} onClick={() => setShowStartConsultModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="action-btn primary" disabled={creatingConsult}>
                  <Stethoscope size={15} /> {creatingConsult ? 'Starting...' : 'Confirm & Start Consultation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Modals
// ─────────────────────────────────────────────────────────────────────────────

function ConsultationSummaryModal({ consultation, patient, onClose, onViewFullCharting }) {
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const statusInfo = formatConsultationStatus(consultation);
  const primaryDiagnosis = consultation.admitting_diagnosis || consultation.diagnosis;
  const vitalMetrics = getVitalMetrics(consultation.vital_signs);
  const refDate = getConsultationReferenceDate(consultation);
  const hasChartDetails = Boolean(
    consultation.progress_notes ||
    consultation.treatment_plan ||
    consultation.doctor_notes ||
    hasPopulatedObjectData(consultation.history_physical_exam) ||
    hasPopulatedObjectData(consultation.review_of_system) ||
    hasPopulatedObjectData(consultation.doctor_orders)
  );

  return (
    <div className="pr-modal-overlay" onClick={onClose}>
      <div className="pr-modal-dialog" style={{ maxWidth: 860 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pr-modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                Consultation #{String(consultation.id).padStart(4, '0')} — Summary
              </h3>
              <span className="badge">{formatConsultationType(consultation.consultation_type)}</span>
              <span className={`badge ${statusInfo.tone}`}>{statusInfo.label}</span>
              <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Lock size={12} /> Read Only
              </span>
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted, #64748b)' }}>
              <strong>{patient.first_name} {patient.last_name}</strong> (ID #{patient.id}) • {consultation.status === 'waiting' && consultation.scheduled_time ? `Scheduled: ${formatDateOnly(refDate)}` : `Recorded: ${formatDateTime(refDate)}`}
            </div>
          </div>
          <button type="button" className="action-btn outline" onClick={onClose} style={{ padding: '6px 10px' }} aria-label="Close Modal">
            <X size={18} />
          </button>
        </div>

        <div className="pr-modal-body pr-readonly-form">
          <div className="pr-form-grid-3">
            <ReadOnlyField label="Attending Physician" value={formatDoctorName(consultation.doctor)} />
            <ReadOnlyField label="Chief Complaint" value={consultation.chief_complaint || '—'} />
            <ReadOnlyField label="Diagnosis / Assessment" value={primaryDiagnosis || '—'} />
          </div>

          {consultation.next_consultation_date && (
            <div className="pr-form-grid-2" style={{ marginTop: 14 }}>
              <ReadOnlyField label="Next Ward Round Scheduled" value={formatDateOnly(consultation.next_consultation_date)} />
              <ReadOnlyField label="Session Updated" value={formatDateTime(consultation.updated_at || consultation.created_at)} />
            </div>
          )}

          {vitalMetrics.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <span className="pr-ro-label" style={{ display: 'block', marginBottom: 6 }}>Recorded Vital Signs</span>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(vitalMetrics.length, 6)}, minmax(105px, 1fr))`, gap: 10 }}>
                {vitalMetrics.map((m) => (
                  <ReadOnlyField key={m.label} label={m.label} value={m.value} />
                ))}
              </div>
            </div>
          )}

          {(consultation.progress_notes || consultation.treatment_plan || (!hasChartDetails && consultation.notes)) && (
            <div style={{ marginTop: 16 }}>
              <ReadOnlyField
                label="Clinical Summary & Plan"
                value={[
                  consultation.progress_notes && `Progress Notes: ${consultation.progress_notes}`,
                  consultation.treatment_plan && `Treatment Plan: ${consultation.treatment_plan}`,
                  !consultation.progress_notes && !consultation.treatment_plan && consultation.notes,
                ].filter(Boolean).join('\n')}
                multiline
                rows={3}
              />
            </div>
          )}
        </div>

        <div className="pr-modal-footer">
          <button type="button" className="action-btn outline" onClick={onClose}>Close</button>
          <button
            type="button"
            className="action-btn primary"
            onClick={() => onViewFullCharting(consultation)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <ClipboardList size={16} />
            View Full Charting (H&amp;PE / ROS / Orders)
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfinementSummaryModal({ admission, patient, consultations = [], prescriptions = [], onClose }) {
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const a = admission;
  const roomLabel = a.room?.room_number || a.source_ward || 'Unassigned';
  const bedLabel = a.bed?.bed_number ? ` • ${a.bed.bed_number}` : '';
  const statusLabel = a.discharge_requested && a.status === 'admitted'
    ? 'AWAITING DISCHARGE'
    : String(a.status || '').replace(/_/g, ' ').toUpperCase();

  const handlePrintSlip = () => {
    const admConsults = (consultations || []).filter((c) => String(c.admission_id) === String(a.id));
    const latestWithOrders = [...admConsults].reverse().find((c) => c.doctor_orders) || admConsults[admConsults.length - 1] || null;
    const activeMeds = (prescriptions || [])
      .filter((rx) => String(rx.admission_id) === String(a.id) && rx.type === 'in_hospital')
      .flatMap((rx) => rx.items || [])
      .filter((item) => item.status === 'active');
    openAdmissionSlipPrint({
      admission: { ...a, patient },
      consultation: latestWithOrders,
      medications: activeMeds,
      doctorOrders: latestWithOrders?.doctor_orders || null,
    });
  };

  return (
    <div className="pr-modal-overlay" onClick={onClose}>
      <div className="pr-modal-dialog" style={{ maxWidth: 880 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pr-modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                Confinement #{String(a.id).padStart(4, '0')} — Admission Record
              </h3>
              {a.admission_entry_type && (
                <span className="badge" style={{ textTransform: 'capitalize' }}>
                  {a.admission_entry_type.replace(/_/g, ' ')}
                </span>
              )}
              {a.oxygen_required && <span className="badge pending">O2 Required</span>}
              {a.philhealth_nbb && <span className="badge active">PhilHealth NBB</span>}
              <span className={`badge ${a.status === 'discharged' || a.status === 'transferred' ? 'completed' : a.discharge_requested ? 'pending' : 'active'}`}>
                {statusLabel}
              </span>
              <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Lock size={12} /> Read Only
              </span>
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted, #64748b)' }}>
              <strong>{patient.first_name} {patient.last_name}</strong> (ID #{patient.id}) • Admitted: {formatDateTime(a.admission_date)}
            </div>
          </div>
          <button type="button" className="action-btn outline" onClick={onClose} style={{ padding: '6px 10px' }} aria-label="Close Modal">
            <X size={18} />
          </button>
        </div>

        <div className="pr-modal-body pr-readonly-form">
          <div className="pr-form-grid-3">
            <ReadOnlyField label="Ward / Room & Bed" value={`${roomLabel}${bedLabel}`} />
            <ReadOnlyField label="Attending Physician" value={a.doctor ? formatDoctorName(a.doctor) : (a.source_admitting_physician || 'Not linked')} />
            <ReadOnlyField label="Admitting Diagnosis" value={a.diagnosis || '—'} />
            <ReadOnlyField label="Admitted Date" value={formatDateTime(a.admission_date)} />
            <ReadOnlyField
              label={a.status === 'transferred' ? 'Transfer Date' : 'Discharge Date'}
              value={a.discharge_date ? formatDateTime(a.discharge_date) : a.status === 'transferred' ? formatDateTime(a.transferred_at) : 'Ongoing'}
            />
            <ReadOnlyField
              label={a.age_at_admission !== null && a.age_at_admission !== undefined ? 'Age / Watchers' : 'Watchers Allowed'}
              value={a.age_at_admission !== null && a.age_at_admission !== undefined
                ? `${a.age_at_admission} yrs • ${a.watcher_count ?? 1} watcher(s)`
                : `${a.watcher_count ?? 1} watcher(s)`}
            />
          </div>

          {(a.source_disposition || a.discharge_notes || a.source_result || a.condition_at_discharge) && (
            <div className="pr-form-grid-2" style={{ marginTop: 14 }}>
              <ReadOnlyField label="Disposition / Discharge Notes" value={a.source_disposition || a.discharge_notes} />
              <ReadOnlyField label="Outcome" value={a.source_result || a.condition_at_discharge} />
            </div>
          )}

          {a.transfer_destination && (
            <div style={{ marginTop: 14 }}>
              <ReadOnlyField
                label="Transfer Details"
                value={`Destination: ${a.transfer_destination}${a.transfer_reason ? ` — Reason: ${a.transfer_reason}` : ''}`}
                multiline
                rows={2}
              />
            </div>
          )}

          {a.treatment_plan && (
            <div style={{ marginTop: 14 }}>
              <ReadOnlyField label="Treatment Plan" value={a.treatment_plan} multiline rows={2} />
            </div>
          )}

          {a.progress_notes && (
            <div style={{ marginTop: 14 }}>
              <ReadOnlyField label="Progress Notes" value={a.progress_notes} multiline rows={2} />
            </div>
          )}

          {(a.side_drip || a.contraptions || a.special_endorsement) && (
            <div className="pr-formal-section" style={{ marginTop: 16, marginBottom: 0 }}>
              <div className="pr-formal-section-header">
                <FileText size={14} />
                <span>Admission Slip (Contraptions, Side Drip &amp; Endorsement)</span>
              </div>
              <div className="pr-formal-section-body">
                <div className="pr-form-grid-2">
                  <ReadOnlyField label="Side Drip" value={a.side_drip || 'None'} />
                  <ReadOnlyField label="Contraptions Attached" value={formatContraptionsSummary(a.contraptions)} />
                  <ReadOnlyField label="Special Endorsement" value={a.special_endorsement || '—'} spanFull multiline rows={2} />
                </div>
              </div>
            </div>
          )}

          {a.notes && (
            <div style={{ marginTop: 14 }}>
              <ReadOnlyField label="Admission Notes" value={a.notes} multiline rows={2} />
            </div>
          )}
        </div>

        <div className="pr-modal-footer">
          <button type="button" className="action-btn outline" onClick={handlePrintSlip} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FileText size={15} /> Print Admission Slip
          </button>
          <button type="button" className="action-btn primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function PrescriptionSummaryModal({ prescription, patient, onClose }) {
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const p = prescription;

  return (
    <div className="pr-modal-overlay" onClick={onClose}>
      <div className="pr-modal-dialog" style={{ maxWidth: 920 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pr-modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                Prescription #{String(p.id).padStart(4, '0')} — Record Details
              </h3>
              <span className="badge" style={{ textTransform: 'capitalize' }}>{String(p.type || '').replace(/_/g, ' ')}</span>
              <span className={`badge ${p.status === 'active' ? 'active' : p.status === 'cancelled' ? 'danger' : p.status === 'pending_encoding' ? 'pending' : 'completed'}`} style={{ textTransform: 'capitalize' }}>
                {String(p.status || 'active').replace(/_/g, ' ')}
              </span>
              <span className={`badge ${p.dispensed ? 'completed' : 'pending'}`}>
                {p.dispensed ? `Dispensed${p.dispensed_at ? ` (${formatDateOnly(p.dispensed_at)})` : ''}` : 'Not Yet Dispensed'}
              </span>
              <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Lock size={12} /> Read Only
              </span>
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted, #64748b)' }}>
              <strong>{patient.first_name} {patient.last_name}</strong> (ID #{patient.id}) • Prescribed: {formatDateTime(p.created_at)}
            </div>
          </div>
          <button type="button" className="action-btn outline" onClick={onClose} style={{ padding: '6px 10px' }} aria-label="Close Modal">
            <X size={18} />
          </button>
        </div>

        <div className="pr-modal-body pr-readonly-form">
          <div className="pr-form-grid-2" style={{ marginBottom: 16 }}>
            <ReadOnlyField label="Prescribing Doctor" value={formatDoctorName(p.doctor)} />
            <ReadOnlyField label="Prescription Notes" value={p.notes || '—'} />
          </div>

          <div className="pr-nested-table" style={{ marginTop: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>Medication</th>
                  <th>Dosage</th>
                  <th>Frequency &amp; Route</th>
                  <th>Duration</th>
                  <th>Fulfillment / Status</th>
                </tr>
              </thead>
              <tbody>
                {(p.items || []).map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.medication_name}</strong>
                      {item.instructions && (
                        <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>{item.instructions}</div>
                      )}
                    </td>
                    <td>{item.dosage || '—'}</td>
                    <td>{formatMedicationFrequency(item)}{item.route ? ` • ${item.route}` : ''}</td>
                    <td>{item.duration || '—'}</td>
                    <td>
                      <span className={`badge ${item.status === 'discontinued' ? 'danger' : item.status === 'completed' ? 'completed' : 'active'}`} style={{ textTransform: 'capitalize', marginRight: 6 }}>
                        {item.status || 'active'}
                      </span>
                      {item.dispensed && <span className="badge completed">Dispensed</span>}
                      {!item.dispensed && item.bought_outside && <span className="badge pending">Bought Outside</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="pr-modal-footer">
          <span style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)' }}>
            Official prescription archive view — read-only record.
          </span>
          <button type="button" className="action-btn primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tabs
// ─────────────────────────────────────────────────────────────────────────────

function TabInformation({ patient, activeLocation }) {
  return (
    <div className="pr-readonly-form">
      <h3 className="pr-section-title">A. Patient Information Form</h3>

      <div className="pr-formal-section">
        <div className="pr-formal-section-header">
          <ShieldCheck size={15} />
          <span>Patient Identification &amp; Admission Status</span>
        </div>
        <div className="pr-formal-section-body">
          <div className="pr-form-grid-3">
            <ReadOnlyField label="First Name" value={patient.first_name} />
            <ReadOnlyField label="Last Name" value={patient.last_name} />
            <ReadOnlyField label="Patient Status / Type" value={`${formatPatientTypeLabel(patient.patient_type)}${patient.status === 'inactive' ? ' (Archived)' : ''}`} />
            <ReadOnlyField label="Date of Birth" value={formatDateOnly(patient.date_of_birth)} />
            <ReadOnlyField label="Age" value={calculateAgeFromDob(patient.date_of_birth, patient.age)} />
            <ReadOnlyField label="Gender" value={patient.gender ? patient.gender.charAt(0).toUpperCase() + patient.gender.slice(1) : '—'} />
            <ReadOnlyField label="Civil Status" value={patient.civil_status ? patient.civil_status.charAt(0).toUpperCase() + patient.civil_status.slice(1) : '—'} />
            <ReadOnlyField label="Patient Category" value={patient.category_of_patient} />
            <ReadOnlyField label="Active Room / Bed" value={activeLocation || 'Not currently assigned'} />
          </div>
        </div>
      </div>

      <div className="pr-formal-section">
        <div className="pr-formal-section-header">
          <Phone size={15} />
          <span>Contact &amp; Demographic Background</span>
        </div>
        <div className="pr-formal-section-body">
          <div className="pr-form-grid-3">
            <ReadOnlyField label="Contact Number" value={patient.contact_number} />
            <ReadOnlyField label="Email Address" value={patient.user?.email || 'No online account'} />
            <ReadOnlyField label="Occupation" value={patient.occupation} />
            <ReadOnlyField label="Place of Birth" value={patient.place_of_birth} />
            <ReadOnlyField label="Religion" value={patient.religion} />
            <ReadOnlyField label="Nationality" value={patient.nationality} />
            <ReadOnlyField label="Residential Address" value={patient.address} spanFull multiline rows={2} />
          </div>
        </div>
      </div>

      <div className="pr-formal-section">
        <div className="pr-formal-section-header">
          <Users size={15} />
          <span>Next of Kin &amp; Emergency Contact</span>
        </div>
        <div className="pr-formal-section-body">
          <div className="pr-form-grid-2">
            <ReadOnlyField label="Next of Kin" value={patient.next_of_kin} />
            <ReadOnlyField label="Relationship" value={patient.relationship} />
            <ReadOnlyField label="Emergency Contact Address" value={patient.emergency_contact_address} spanFull multiline rows={2} />
          </div>
        </div>
      </div>
    </div>
  );
}

function TabConsultations({ consultations, onOpenSummaryModal }) {
  const [filter, setFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 3;

  const sortedConsultations = useMemo(() => {
    return [...consultations].sort((a, b) => {
      const timeA = new Date(getConsultationReferenceDate(a)).getTime();
      const timeB = new Date(getConsultationReferenceDate(b)).getTime();
      return timeB - timeA;
    });
  }, [consultations]);

  const dateScopedConsultations = useMemo(() => {
    if (!dateFilter) return sortedConsultations;
    return sortedConsultations.filter((c) => toManilaYmd(getConsultationReferenceDate(c)) === dateFilter);
  }, [sortedConsultations, dateFilter]);

  const counts = useMemo(() => ({
    all: dateScopedConsultations.length,
    completed: dateScopedConsultations.filter((c) => c.status === 'completed' || c.status === 'admitted').length,
    active: dateScopedConsultations.filter((c) => c.status === 'waiting' || c.status === 'in_session').length,
  }), [dateScopedConsultations]);

  const visibleConsultations = useMemo(() => {
    if (filter === 'completed') {
      return dateScopedConsultations.filter((c) => c.status === 'completed' || c.status === 'admitted');
    }
    if (filter === 'active') {
      return dateScopedConsultations.filter((c) => c.status === 'waiting' || c.status === 'in_session');
    }
    return dateScopedConsultations;
  }, [dateScopedConsultations, filter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, dateFilter]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(visibleConsultations.length / itemsPerPage));
    if (currentPage > maxPage) setCurrentPage(maxPage);
  }, [visibleConsultations.length, currentPage]);

  const paginatedConsultations = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return visibleConsultations.slice(start, start + itemsPerPage);
  }, [visibleConsultations, currentPage]);

  if (consultations.length === 0) return <EmptyState title="No Consultations Recorded" />;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>B. Consultations &amp; Session History</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <DateFilterControl value={dateFilter} onChange={setDateFilter} ariaLabel="Filter consultations by date" />
          {[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'completed', label: `Completed / Admitted (${counts.completed})` },
            { id: 'active', label: `Active / Scheduled (${counts.active})` },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => setFilter(btn.id)}
              className={`action-btn ${filter === btn.id ? 'primary' : 'outline'}`}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {visibleConsultations.length === 0 ? (
        <EmptyState title="No matching consultations" message="Try clearing the date filter or switching the consultation status filter." />
      ) : (
        <>
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Consultation Number</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedConsultations.map((c) => (
                  <tr key={c.id}>
                    <td><strong>Consultation #{String(c.id).padStart(4, '0')}</strong></td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="action-btn outline"
                        onClick={() => onOpenSummaryModal(c)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <Eye size={14} /> View Summary
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalItems={visibleConsultations.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="consultations"
          />
        </>
      )}
    </div>
  );
}

function TabAdmissions({ admissions, onOpenViewModal }) {
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 3;

  const sortedAdmissions = useMemo(() => {
    return [...admissions].sort((a, b) => new Date(b.admission_date).getTime() - new Date(a.admission_date).getTime());
  }, [admissions]);

  const filteredAdmissions = useMemo(() => {
    if (!dateFilter) return sortedAdmissions;
    return sortedAdmissions.filter((a) => toManilaYmd(a.admission_date) === dateFilter);
  }, [sortedAdmissions, dateFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateFilter]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredAdmissions.length / itemsPerPage));
    if (currentPage > maxPage) setCurrentPage(maxPage);
  }, [filteredAdmissions.length, currentPage]);

  const paginatedAdmissions = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredAdmissions.slice(start, start + itemsPerPage);
  }, [filteredAdmissions, currentPage]);

  if (admissions.length === 0) return <EmptyState title="No Confinements Recorded" />;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>
          C. Confinements &amp; Admissions
        </h3>
        <DateFilterControl value={dateFilter} onChange={setDateFilter} ariaLabel="Filter confinements by admission date" />
      </div>

      {filteredAdmissions.length === 0 ? (
        <EmptyState title="No matching confinements" message="Try clearing the date filter above." />
      ) : (
        <>
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Confinement Number</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedAdmissions.map((a) => (
                  <tr key={a.id}>
                    <td><strong>Confinement #{String(a.id).padStart(4, '0')}</strong></td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="action-btn outline"
                        onClick={() => onOpenViewModal(a)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <Eye size={14} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalItems={filteredAdmissions.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="confinements"
          />
        </>
      )}
    </div>
  );
}

function TabPrescriptions({ prescriptions, onOpenViewModal }) {
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 3;

  const sortedPrescriptions = useMemo(() => {
    return [...prescriptions].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [prescriptions]);

  const filteredPrescriptions = useMemo(() => {
    if (!dateFilter) return sortedPrescriptions;
    return sortedPrescriptions.filter((p) => toManilaYmd(p.created_at) === dateFilter);
  }, [sortedPrescriptions, dateFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateFilter]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredPrescriptions.length / itemsPerPage));
    if (currentPage > maxPage) setCurrentPage(maxPage);
  }, [filteredPrescriptions.length, currentPage]);

  const paginatedPrescriptions = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredPrescriptions.slice(start, start + itemsPerPage);
  }, [filteredPrescriptions, currentPage]);

  if (prescriptions.length === 0) return <EmptyState title="No Prescriptions Recorded" />;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>
          D. Prescriptions
        </h3>
        <DateFilterControl value={dateFilter} onChange={setDateFilter} ariaLabel="Filter prescriptions by date" />
      </div>

      {filteredPrescriptions.length === 0 ? (
        <EmptyState title="No matching prescriptions" message="Try clearing the date filter above." />
      ) : (
        <>
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Prescription Number</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedPrescriptions.map((p) => (
                  <tr key={p.id}>
                    <td><strong>Prescription #{String(p.id).padStart(4, '0')}</strong></td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="action-btn outline"
                        onClick={() => onOpenViewModal(p)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <Eye size={14} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalItems={filteredPrescriptions.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="prescriptions"
          />
        </>
      )}
    </div>
  );
}

function TabMedications({ prescriptions }) {
  const [dateFilter, setDateFilter] = useState('');

  const allMeds = useMemo(
    () => prescriptions.flatMap((p) => (p.items || []).map((i) => ({ ...i, prescription: p }))),
    [prescriptions]
  );

  const filteredMeds = useMemo(() => {
    if (!dateFilter) return allMeds;
    return allMeds.filter((m) => toManilaYmd(m.prescription?.created_at) === dateFilter);
  }, [allMeds, dateFilter]);

  if (allMeds.length === 0) return <EmptyState title="No Medications Prescribed" />;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>E. Medications</h3>
        <DateFilterControl value={dateFilter} onChange={setDateFilter} ariaLabel="Filter medications by prescribed date" />
      </div>

      {filteredMeds.length === 0 ? (
        <EmptyState title="No matching medications" message="Try clearing the date filter above." />
      ) : (
        <div className="id-table-container">
          <table className="id-table">
            <thead>
              <tr>
                <th>Date Prescribed</th>
                <th>Medication</th>
                <th>Dosage</th>
                <th>Frequency</th>
                <th>Route</th>
                <th>Duration</th>
                <th>Doctor</th>
                <th>Dispense / Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredMeds.map((m) => (
                <tr key={m.id}>
                  <td>{formatDateOnly(m.prescription?.created_at)}</td>
                  <td>
                    <strong>{m.medication_name}</strong>
                    {m.instructions && <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>{m.instructions}</div>}
                  </td>
                  <td>{m.dosage || '—'}</td>
                  <td>{formatMedicationFrequency(m)}</td>
                  <td style={{ textTransform: 'capitalize' }}>{m.route || '—'}</td>
                  <td>{m.duration || '—'}</td>
                  <td>{formatDoctorName(m.prescription?.doctor)}</td>
                  <td>
                    <span className={`badge ${m.status === 'active' ? 'active' : m.status === 'discontinued' ? 'danger' : 'completed'}`} style={{ textTransform: 'capitalize', marginRight: 6 }}>
                      {m.status}
                    </span>
                    {m.dispensed ? (
                      <span className="badge completed">Dispensed</span>
                    ) : m.bought_outside ? (
                      <span className="badge pending">Outside</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TabAdministrations({ schedules }) {
  const [marFilter, setMarFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 3;

  const filteredSchedules = useMemo(() => {
    const list = schedules || [];
    if (marFilter === 'administered') return list.filter((s) => s.status === 'administered' || s.status === 'completed');
    if (marFilter === 'pending') return list.filter((s) => s.status === 'pending');
    if (marFilter === 'missed') return list.filter((s) => ['missed', 'skipped', 'refused'].includes(s.status));
    return list;
  }, [schedules, marFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [marFilter]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredSchedules.length / itemsPerPage));
    if (currentPage > maxPage) setCurrentPage(maxPage);
  }, [filteredSchedules.length, currentPage]);

  const paginatedSchedules = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredSchedules.slice(start, start + itemsPerPage);
  }, [filteredSchedules, currentPage]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>
            F. Medication Administrations (MAR)
          </h3>
          <span className="pr-live-pill">
            <span className="pr-live-dot" />
            Live Updates
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: `All (${(schedules || []).length})` },
            { id: 'administered', label: 'Administered' },
            { id: 'pending', label: 'Pending' },
            { id: 'missed', label: 'Missed / Skipped / Refused' },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => setMarFilter(btn.id)}
              className={`action-btn ${marFilter === btn.id ? 'primary' : 'outline'}`}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {filteredSchedules.length === 0 ? (
        <EmptyState title="No Medication Schedules Found" message="No scheduled doses match the selected status filter." />
      ) : (
        <>
          <div className="pr-live-scroll-box">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Scheduled Time</th>
                  <th>Medication</th>
                  <th>Route</th>
                  <th>Actual Admin Time</th>
                  <th>Administered By</th>
                  <th>Verification</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {paginatedSchedules.map((s) => {
                  const adminTime = s.administered_at || s.actual_administration_time;
                  return (
                    <tr key={s.id}>
                      <td>{formatDateTime(s.scheduled_time)}</td>
                      <td>
                        <strong>{s.prescriptionItem?.medication_name || '—'}</strong>
                        {s.prescriptionItem?.dosage && (
                          <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>{s.prescriptionItem.dosage}</div>
                        )}
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>{s.prescriptionItem?.route || '—'}</td>
                      <td>{adminTime ? formatDateTime(adminTime) : '—'}</td>
                      <td>{formatStaffName(s.administeredBy)}</td>
                      <td>
                        {s.qr_scan_reference ? (
                          <span className="badge active" title={s.qr_scan_reference}>QR Verified</span>
                        ) : (
                          <span style={{ opacity: 0.6, fontSize: '0.82rem' }}>Scheduled</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${s.status === 'completed' || s.status === 'administered' ? 'active' : ['missed', 'refused'].includes(s.status) ? 'danger' : 'pending'}`}
                          style={{ textTransform: 'capitalize' }}
                        >
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalItems={filteredSchedules.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="medications"
          />
        </>
      )}
    </div>
  );
}

function TabNursingCareLogs({ nursingActivities }) {
  const [careFilter, setCareFilter] = useState('all');

  const filteredActivities = useMemo(() => {
    const list = nursingActivities || [];
    if (careFilter === 'meds') return list.filter((a) => ['oral_medication', 'antibiotic_injection', 'basket_refill_check'].includes(a.activity_type));
    if (careFilter === 'iv') return list.filter((a) => ['iv_fluid_start', 'iv_fluid_replace'].includes(a.activity_type));
    if (careFilter === 'vitals') return list.filter((a) => a.activity_type === 'vital_signs');
    if (careFilter === 'orders') return list.filter((a) => ['lab_specimen', 'order_carryout'].includes(a.activity_type));
    if (careFilter === 'dar') return list.filter((a) => ['dar_note', 'shift_endorsement'].includes(a.activity_type));
    return list;
  }, [nursingActivities, careFilter]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>
            G. Bedside Nursing &amp; NA Care Logs ({(nursingActivities || []).length})
          </h3>
          <span className="pr-live-pill">
            <span className="pr-live-dot" />
            Live Sync
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: 'All Logs' },
            { id: 'vitals', label: 'Vital Signs & I/O' },
            { id: 'iv', label: 'IV Fluids' },
            { id: 'meds', label: 'Meds / Injections' },
            { id: 'orders', label: 'Labs & Orders' },
            { id: 'dar', label: 'DAR / Endorsements' },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => setCareFilter(btn.id)}
              className={`action-btn ${careFilter === btn.id ? 'primary' : 'outline'}`}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {filteredActivities.length === 0 ? (
        <EmptyState title="No Nursing Care Logs" message="No recorded vital signs, IV fluid, medication, or DAR nursing logs match this filter." />
      ) : (
        <div className="pr-list-container">
          {filteredActivities.map((act) => (
            <div key={act.id} className="pr-history-card">
              <div className="pr-card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="badge active">{ACTIVITY_LABELS[act.activity_type] || act.activity_type}</span>
                  {act.shift && (
                    <span className="badge" style={{ textTransform: 'uppercase' }}>{act.shift} Shift</span>
                  )}
                  {act.title && <strong>{act.title}</strong>}
                </div>
                <span className="pr-date">{formatDateTime(act.performed_at || act.created_at)}</span>
              </div>
              <div className="pr-card-body">
                <div className="pr-detail-grid">
                  <FieldBox
                    label="Recorded By"
                    value={`${formatStaffName(act.performedBy)}${act.staff_role_context ? ` (${ROLE_CONTEXT_LABELS[act.staff_role_context] || act.staff_role_context})` : ''}`}
                  />
                  <FieldBox label="Activity Details" value={renderActivitySummary(act)} spanFull />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DischargeSummaryModal({ record, patient, prescriptions = [], qrCodes = [], onClose }) {
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const d = record;
  const isPending = d.status === 'admitted' && d.discharge_requested;
  const isTransfer = d.status === 'transferred' || d.status === 'pending_transfer';
  const refDate = d.discharge_date || d.transferred_at || d.transfer_requested_at || d.discharge_requested_at;
  const roomLabel = `${d.room?.room_number || d.source_ward || 'Unassigned'}${d.bed?.bed_number ? ` • ${d.bed.bed_number}` : ''}`;
  const slip = d.discharge_slip_data || null;
  const dischargeRx = (prescriptions || []).find((rx) => String(rx.admission_id) === String(d.id) && rx.type === 'discharge') || null;
  const dischargeQr = (qrCodes || []).find((q) => String(q.admission_id) === String(d.id) && q.type === 'discharge') || null;

  const handlePrintDischargeForms = () => {
    openDischargeDocumentsPrint({
      admission: { ...d, patient },
      prescription: dischargeRx,
      qrCodeStr: dischargeQr?.code || '',
      checkedByName: slip?.checked_by || '',
    });
  };

  return (
    <div className="pr-modal-overlay" onClick={onClose}>
      <div className="pr-modal-dialog" style={{ maxWidth: 920 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pr-modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                {isTransfer ? 'Transfer' : isPending ? 'Pending Discharge Request' : 'Discharge'} — Confinement #{String(d.id).padStart(4, '0')}
              </h3>
              <span className={`badge ${isPending || d.status === 'pending_transfer' ? 'pending' : 'completed'}`} style={{ textTransform: 'capitalize' }}>
                {isPending ? 'Awaiting Desk Finalization' : String(d.status || '').replace(/_/g, ' ')}
              </span>
              <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Lock size={12} /> Read Only
              </span>
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted, #64748b)' }}>
              <strong>{patient.first_name} {patient.last_name}</strong> (ID #{patient.id}) • {refDate ? formatDateTime(refDate) : 'Pending final date'}
            </div>
          </div>
          <button type="button" className="action-btn outline" onClick={onClose} style={{ padding: '6px 10px' }} aria-label="Close Modal">
            <X size={18} />
          </button>
        </div>

        <div className="pr-modal-body pr-readonly-form">
          {isTransfer ? (
            <>
              <div className="pr-form-grid-3">
                <ReadOnlyField label="Confinement Reference" value={`Confinement #${String(d.id).padStart(4, '0')}`} />
                <ReadOnlyField label="Ward / Room & Bed" value={roomLabel} />
                <ReadOnlyField label="Transfer Date" value={formatDateTime(d.transferred_at || d.transfer_requested_at)} />
                <ReadOnlyField label="Destination" value={d.transfer_destination} />
                <ReadOnlyField label="Attending Physician" value={d.doctor ? formatDoctorName(d.doctor) : (d.source_admitting_physician || '—')} />
                <ReadOnlyField label="Admitting Diagnosis" value={d.diagnosis || '—'} />
              </div>
              <div style={{ marginTop: 14 }}>
                <ReadOnlyField label="Transfer Reason" value={d.transfer_reason} multiline rows={3} />
              </div>
            </>
          ) : (
            <>
              <div className="pr-form-grid-3">
                <ReadOnlyField label="Confinement Reference" value={`Confinement #${String(d.id).padStart(4, '0')}`} />
                <ReadOnlyField label="Final Diagnosis" value={d.final_diagnosis || d.diagnosis} />
                <ReadOnlyField label="Code No. (ICD / RVU)" value={d.icd_code || d.source_icd_rvu_code || '—'} />
                <ReadOnlyField label="Condition upon Discharge" value={d.condition_at_discharge || d.source_result} />
                <ReadOnlyField label="Disposition" value={d.discharge_disposition || d.source_disposition || 'Discharged'} />
                <ReadOnlyField label="No. of Days in Hospital" value={computeDaysInHospital(d.admission_date, d.discharge_date, d.source_total_days)} />
                <ReadOnlyField label={isPending ? 'Discharge Requested' : 'Discharge Date & Time'} value={formatDateTime(refDate)} />
                <ReadOnlyField label="Attending Physician" value={d.doctor ? formatDoctorName(d.doctor) : (d.source_admitting_physician || '—')} />
                <ReadOnlyField label="Follow-up Date" value={formatDateOnly(d.follow_up_date)} />
              </div>
              <div className="pr-form-grid-2" style={{ marginTop: 14 }}>
                <ReadOnlyField label="Complication" value={d.complication || 'None'} />
                <ReadOnlyField label="Surgical Procedure / Pathological Reports" value={d.surgical_procedure || 'None'} />
              </div>
              <div style={{ marginTop: 14 }}>
                <ReadOnlyField label="Summary / Discharge Notes" value={d.discharge_summary || d.discharge_notes} multiline rows={3} />
              </div>
              <div style={{ marginTop: 14 }}>
                <ReadOnlyField label="Follow-up Instructions" value={d.follow_up_instructions} multiline rows={2} />
              </div>

              {slip && (
                <div className="pr-formal-section" style={{ marginTop: 16, marginBottom: 0 }}>
                  <div className="pr-formal-section-header">
                    <ClipboardList size={14} />
                    <span>Discharge Slip — Clearance &amp; Equipment Checklist</span>
                  </div>
                  <div className="pr-formal-section-body">
                    <div className="pr-form-grid-2">
                      <ReadOnlyField
                        label="OUT Clearance"
                        value={OUT_CLEARANCE_DEPARTMENTS.filter((dept) => slip.out_clearance?.[dept.key]).map((dept) => dept.label).join(', ') || 'None checked'}
                      />
                      <ReadOnlyField
                        label="IN / Returned Equipment"
                        value={IN_EQUIPMENT_ITEMS.filter((eq) => slip.in_equipment?.[eq.key]).map((eq) => eq.label).join(', ') || 'None checked'}
                      />
                    </div>
                    <div className="pr-form-grid-3" style={{ marginTop: 12 }}>
                      <ReadOnlyField label="PhilHealth" value={slip.philhealth_status || '—'} />
                      <ReadOnlyField label="Checked By" value={slip.checked_by || '—'} />
                      <ReadOnlyField label="Clearance Remarks" value={slip.remarks || '—'} />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="pr-modal-footer">
          {!isTransfer ? (
            <button type="button" className="action-btn outline" onClick={handlePrintDischargeForms} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <FileText size={15} /> Print Discharge Forms (Home Med / Slip / Face Sheet)
            </button>
          ) : (
            <span style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)' }}>Transfer record archive</span>
          )}
          <button type="button" className="action-btn primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function TabDischarges({ admissions, onOpenViewModal }) {
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 3;

  const dischargeRecords = useMemo(() => {
    const filtered = (admissions || []).filter(
      (a) =>
        a.status === 'discharged' ||
        a.status === 'transferred' ||
        a.status === 'pending_transfer' ||
        a.discharge_requested
    );
    return filtered.sort((a, b) => {
      const timeA = new Date(a.discharge_date || a.transferred_at || a.transfer_requested_at || a.discharge_requested_at || a.updated_at || a.created_at).getTime();
      const timeB = new Date(b.discharge_date || b.transferred_at || b.transfer_requested_at || b.discharge_requested_at || b.updated_at || b.created_at).getTime();
      return timeB - timeA;
    });
  }, [admissions]);

  const filteredRecords = useMemo(() => {
    if (!dateFilter) return dischargeRecords;
    return dischargeRecords.filter((d) => {
      const ref = d.discharge_date || d.transferred_at || d.transfer_requested_at || d.discharge_requested_at;
      return toManilaYmd(ref) === dateFilter;
    });
  }, [dischargeRecords, dateFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateFilter]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredRecords.length / itemsPerPage));
    if (currentPage > maxPage) setCurrentPage(maxPage);
  }, [filteredRecords.length, currentPage]);

  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRecords.slice(start, start + itemsPerPage);
  }, [filteredRecords, currentPage]);

  if (dischargeRecords.length === 0) return <EmptyState title="No Discharges or Transfers Recorded" />;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>H. Discharges &amp; Transfers</h3>
        <DateFilterControl value={dateFilter} onChange={setDateFilter} ariaLabel="Filter discharges by date" />
      </div>

      {filteredRecords.length === 0 ? (
        <EmptyState title="No matching discharge or transfer records" message="Try clearing the date filter above." />
      ) : (
        <>
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Discharge / Transfer Record</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRecords.map((d) => {
                  const isPending = d.status === 'admitted' && d.discharge_requested;
                  const isTransfer = d.status === 'transferred' || d.status === 'pending_transfer';
                  const typeLabel = isTransfer ? 'Transfer' : isPending ? 'Pending Discharge' : 'Discharge';
                  return (
                    <tr key={d.id}>
                      <td>
                        <strong>{typeLabel} — Confinement #{String(d.id).padStart(4, '0')}</strong>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="action-btn outline"
                          onClick={() => onOpenViewModal(d)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        >
                          <Eye size={14} /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalItems={filteredRecords.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="discharges"
          />
        </>
      )}
    </div>
  );
}

function TabQrCodes({ qrCodes }) {
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 3;

  const filteredQrCodes = useMemo(() => {
    const sorted = [...(qrCodes || [])].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    if (!dateFilter) return sorted;
    return sorted.filter((q) => toManilaYmd(q.created_at) === dateFilter);
  }, [qrCodes, dateFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateFilter]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredQrCodes.length / itemsPerPage));
    if (currentPage > maxPage) setCurrentPage(maxPage);
  }, [filteredQrCodes.length, currentPage]);

  const paginatedQrCodes = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredQrCodes.slice(start, start + itemsPerPage);
  }, [filteredQrCodes, currentPage]);

  if (!qrCodes || qrCodes.length === 0) return <EmptyState title="No QR Codes Bound" />;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>I. QR Bindings</h3>
        <DateFilterControl value={dateFilter} onChange={setDateFilter} ariaLabel="Filter QR bindings by created date" />
      </div>

      {filteredQrCodes.length === 0 ? (
        <EmptyState title="No matching QR bindings" message="Try clearing the date filter above." />
      ) : (
        <>
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>QR Token Code</th>
                  <th>Created Date</th>
                  <th>First Scan</th>
                  <th>Binding Status</th>
                </tr>
              </thead>
              <tbody>
                {paginatedQrCodes.map((q) => (
                  <tr key={q.id}>
                    <td style={{ textTransform: 'capitalize' }}>{String(q.type || '').replace(/_/g, ' ')}</td>
                    <td><code>{q.code}</code></td>
                    <td>{formatDateOnly(q.created_at)}</td>
                    <td>{q.first_scan_date ? formatDateOnly(q.first_scan_date) : 'Never'}</td>
                    <td>
                      <span className={`badge ${q.status === 'bound' ? 'active' : q.status === 'active' ? 'pending' : 'danger'}`} style={{ textTransform: 'capitalize' }}>
                        {q.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalItems={filteredQrCodes.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="QR bindings"
          />
        </>
      )}
    </div>
  );
}

function TabTimeline({ sectionLetter = 'I', consultations, admissions, prescriptions, schedules, nursingActivities }) {
  const [categoryFilter, setCategoryFilter] = useState('all');

  const events = useMemo(() => {
    const list = [];

    (consultations || []).forEach((c) => {
      const statusInfo = formatConsultationStatus(c);
      const diagnosisText = c.admitting_diagnosis || c.diagnosis || c.chief_complaint || 'Pending assessment';
      const eventDate = c.status === 'completed' || c.status === 'admitted'
        ? c.updated_at
        : (c.scheduled_time || c.created_at);
      list.push({
        id: `cons-${c.id}`,
        type: 'consultation',
        date: new Date(eventDate),
        title: `${formatConsultationType(c.consultation_type)} (${statusInfo.label}) — ${formatDoctorName(c.doctor, 'Doctor')}`,
        desc: `Diagnosis: ${diagnosisText}`,
      });
    });

    (admissions || []).forEach((a) => {
      const location = `${a.room?.room_number || a.source_ward || 'Unassigned'}${a.bed?.bed_number ? ` (${a.bed.bed_number})` : ''}`;
      const physician = a.doctor ? formatDoctorName(a.doctor) : (a.source_admitting_physician || 'Not linked');
      list.push({
        id: `adm-${a.id}`,
        type: 'admission',
        date: new Date(a.admission_date),
        title: 'Patient Admitted',
        desc: `Location: ${location} | Attending: ${physician}${a.diagnosis ? ` | Diagnosis: ${a.diagnosis}` : ''}`,
      });
      if (a.discharge_date) {
        list.push({
          id: `dis-${a.id}`,
          type: 'discharge',
          date: new Date(a.discharge_date),
          title: 'Patient Discharged',
          desc: `Final Diagnosis: ${a.final_diagnosis || a.diagnosis || 'N/A'}`,
        });
      } else if (a.transferred_at) {
        list.push({
          id: `trf-${a.id}`,
          type: 'discharge',
          date: new Date(a.transferred_at),
          title: 'Patient Transferred',
          desc: `Destination: ${a.transfer_destination || 'N/A'}`,
        });
      }
    });

    (prescriptions || []).forEach((p) => {
      list.push({
        id: `pres-${p.id}`,
        type: 'prescription',
        date: new Date(p.created_at),
        title: `Prescription Created (${String(p.type || '').replace(/_/g, ' ')})`,
        desc: `${p.items?.length || 0} medication(s) prescribed by ${formatDoctorName(p.doctor)}`,
      });
    });

    (schedules || []).forEach((s) => {
      const adminTime = s.administered_at || s.actual_administration_time;
      if ((s.status === 'completed' || s.status === 'administered') && adminTime) {
        list.push({
          id: `admin-${s.id}`,
          type: 'administration',
          date: new Date(adminTime),
          title: `Medication Administered: ${s.prescriptionItem?.medication_name || 'Medication'}`,
          desc: `Administered by ${formatStaffName(s.administeredBy, 'Staff')}`,
        });
      }
    });

    (nursingActivities || []).forEach((act) => {
      list.push({
        id: `nact-${act.id}`,
        type: 'administration',
        date: new Date(act.performed_at || act.created_at),
        title: `${ACTIVITY_LABELS[act.activity_type] || act.activity_type}${act.title ? `: ${act.title}` : ''}`,
        desc: `${formatStaffName(act.performedBy)} — ${renderActivitySummary(act)}`,
      });
    });

    return list.sort((a, b) => b.date - a.date);
  }, [consultations, admissions, prescriptions, schedules, nursingActivities]);

  const visibleEvents = useMemo(() => {
    if (categoryFilter === 'all') return events;
    return events.filter((e) => e.type === categoryFilter);
  }, [events, categoryFilter]);

  if (events.length === 0) return <EmptyState title="No Activity Timeline" />;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 className="pr-section-title" style={{ margin: 0, paddingBottom: 0, borderBottom: 'none' }}>
            {sectionLetter}. Patient Record Timeline ({visibleEvents.length})
          </h3>
          <span className="pr-live-pill">
            <span className="pr-live-dot" />
            Live Scroll Feed
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: 'All' },
            { id: 'consultation', label: 'Consultations' },
            { id: 'admission', label: 'Confinements' },
            { id: 'prescription', label: 'Prescriptions' },
            { id: 'administration', label: 'MAR & Nursing' },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => setCategoryFilter(btn.id)}
              className={`action-btn ${categoryFilter === btn.id ? 'primary' : 'outline'}`}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <EmptyState title="No Matching Timeline Events" message="Try selecting a different timeline filter." />
      ) : (
        <div className="pr-timeline-scroll">
          <div className="pr-timeline">
            {visibleEvents.map((event) => (
              <div key={event.id} className="timeline-item">
                <div className={`timeline-icon ${event.type}`}>
                  {event.type === 'consultation' && <Stethoscope size={16} />}
                  {event.type === 'admission' && <Bed size={16} />}
                  {event.type === 'discharge' && <Activity size={16} />}
                  {event.type === 'prescription' && <FileText size={16} />}
                  {event.type === 'administration' && <Syringe size={16} />}
                </div>
                <div className="timeline-content">
                  <span className="timeline-date">{event.date.toLocaleString()}</span>
                  <h4>{event.title}</h4>
                  <p>{event.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyState({ title, message }) {
  return (
    <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--admin-text-muted, #64748b)' }}>
      <h4 style={{ color: 'var(--admin-text, #0f172a)', marginBottom: 8 }}>{title}</h4>
      <p>{message || 'There are no records available in this section yet.'}</p>
    </div>
  );
}
