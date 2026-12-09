import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import api from '../../services/api';
import { ArrowLeft, Lock, ClipboardList } from 'lucide-react';
import HistoryPhysicalExamForm from '../../components/doctor/HistoryPhysicalExamForm';
import ReviewOfSystemForm from '../../components/doctor/ReviewOfSystemForm';
import ProgressNotesOrdersForm from '../../components/doctor/ProgressNotesOrdersForm';
import {
  formatDoctorName,
  formatDateTime,
  formatDateOnly,
  formatConsultationType,
  formatConsultationStatus,
  getConsultationReferenceDate,
  hasPopulatedObjectData,
} from '../../utils/patientRecordHelpers';
import '../../styles/patient-record.css';

export default function ConsultationCharting() {
  const { id, consultationId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith('/admin')
    ? '/admin'
    : location.pathname.startsWith('/info-desk')
      ? '/info-desk'
      : '/doctor';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [consultation, setConsultation] = useState(null);
  const [chartTab, setChartTab] = useState('hpe');

  useEffect(() => {
    async function loadConsultation() {
      try {
        setLoading(true);
        setError('');
        const { data } = await api.get(`/consultations/${consultationId}`);
        const record = data?.data || null;
        setConsultation(record);
        if (record) {
          const hasHpe = hasPopulatedObjectData(record.history_physical_exam);
          const hasRos = hasPopulatedObjectData(record.review_of_system);
          const hasOrders = Boolean(
            record.progress_notes ||
            record.treatment_plan ||
            record.doctor_notes ||
            hasPopulatedObjectData(record.doctor_orders)
          );
          setChartTab(hasHpe ? 'hpe' : hasOrders ? 'orders' : hasRos ? 'ros' : 'hpe');
        }
      } catch (err) {
        console.error('Failed to load consultation chart:', err);
        setError(err.response?.data?.message || 'Failed to load consultation charting record.');
      } finally {
        setLoading(false);
      }
    }
    loadConsultation();
  }, [consultationId]);

  const backToRecord = () => navigate(`${basePath}/patients/${id}?tab=consultations`);

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', padding: 40 }}>
        <p style={{ color: 'var(--admin-text-muted, #64748b)' }}>Loading Consultation Charting Forms...</p>
      </div>
    );
  }

  if (error || !consultation) {
    return (
      <div style={{ padding: 24 }}>
        <button className="action-btn outline" onClick={backToRecord}>
          <ArrowLeft size={16} /> Back to Patient Record
        </button>
        <div className="pr-content-card" style={{ marginTop: 20, padding: 32, textAlign: 'center' }}>
          <h3>{error || 'Consultation Not Found'}</h3>
        </div>
      </div>
    );
  }

  const patient = consultation.patient;
  const statusInfo = formatConsultationStatus(consultation);
  const primaryDiagnosis = consultation.admitting_diagnosis || consultation.diagnosis || '—';
  const refDate = getConsultationReferenceDate(consultation);

  const hasHpe = hasPopulatedObjectData(consultation.history_physical_exam);
  const hasRos = hasPopulatedObjectData(consultation.review_of_system);
  const hasOrders = Boolean(
    consultation.progress_notes ||
    consultation.treatment_plan ||
    consultation.doctor_notes ||
    hasPopulatedObjectData(consultation.doctor_orders)
  );

  return (
    <div className="patient-record-container">
      {/* Header Card */}
      <div className="pr-header-card">
        <div className="pr-header">
          <div className="pr-header-left">
            <button className="pr-back-icon" onClick={backToRecord} title="Back to Patient Record">
              <ArrowLeft size={18} />
            </button>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                <h2 className="pr-patient-name" style={{ margin: 0 }}>
                  Full Clinical Charting — Consultation #{String(consultation.id).padStart(4, '0')}
                </h2>
                <span className="badge">{formatConsultationType(consultation.consultation_type)}</span>
                <span className={`badge ${statusInfo.tone}`}>{statusInfo.label}</span>
                <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Lock size={12} /> Read Only
                </span>
              </div>
              <div className="pr-patient-meta">
                <span>
                  <strong>Patient:</strong> {patient ? `${patient.first_name} ${patient.last_name} (ID #${patient.id})` : `ID #${consultation.patient_id}`}
                </span>
                <span className="dot">•</span>
                <span><strong>Attending:</strong> {formatDoctorName(consultation.doctor)}</span>
                <span className="dot">•</span>
                <span>
                  <strong>{consultation.status === 'waiting' && consultation.scheduled_time ? 'Scheduled Date' : 'Recorded'}:</strong>{' '}
                  {consultation.status === 'waiting' && consultation.scheduled_time ? formatDateOnly(refDate) : formatDateTime(refDate)}
                </span>
              </div>
            </div>
          </div>
          <div className="pr-header-right">
            <button type="button" className="action-btn outline" onClick={backToRecord}>
              <ArrowLeft size={16} /> Back to Patient Record
            </button>
          </div>
        </div>

        {/* Form Switcher Strip */}
        <div className="pr-tabs-bar">
          <div className="pr-tabs-scroll" style={{ gap: 8 }}>
            {[
              { id: 'hpe', label: '1. History & Physical Exam', recorded: hasHpe },
              { id: 'ros', label: '2. Review of System', recorded: hasRos },
              { id: 'orders', label: "3. Progress Notes & Doctor's Orders", recorded: hasOrders },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`pr-tab-btn ${chartTab === tab.id ? 'active' : ''}`}
                onClick={() => setChartTab(tab.id)}
                style={{ maxWidth: 'none' }}
              >
                <ClipboardList size={16} />
                <span style={{ maxWidth: 'none', opacity: 1, marginLeft: 8 }}>
                  {tab.label}{!tab.recorded ? ' (Empty)' : ''}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Form Body */}
      <main className="pr-content-full">
        <div className="pr-content-card pr-readonly-form">
          <div className="pr-form-grid-3" style={{ marginBottom: 20 }}>
            <div className="pr-ro-field">
              <label className="pr-ro-label">Admitting / Primary Diagnosis</label>
              <input type="text" className="pr-ro-input" value={primaryDiagnosis} readOnly disabled />
            </div>
            <div className="pr-ro-field">
              <label className="pr-ro-label">Chief Complaint</label>
              <input type="text" className="pr-ro-input" value={consultation.chief_complaint || '—'} readOnly disabled />
            </div>
            <div className="pr-ro-field">
              <label className="pr-ro-label">Next Scheduled Ward Round</label>
              <input
                type="text"
                className="pr-ro-input"
                value={consultation.next_consultation_date ? formatDateOnly(consultation.next_consultation_date) : '—'}
                readOnly
                disabled
              />
            </div>
          </div>

          {chartTab === 'hpe' && (
            <HistoryPhysicalExamForm
              value={consultation.history_physical_exam}
              chiefComplaint={consultation.chief_complaint || ''}
              vitals={consultation.vital_signs || {}}
              readOnly={true}
            />
          )}

          {chartTab === 'ros' && (
            <ReviewOfSystemForm
              value={consultation.review_of_system}
              readOnly={true}
            />
          )}

          {chartTab === 'orders' && (
            <ProgressNotesOrdersForm
              value={consultation.doctor_orders}
              progressNotes={consultation.progress_notes || consultation.doctor_notes || ''}
              treatmentPlan={consultation.treatment_plan || ''}
              vitals={consultation.vital_signs || {}}
              isInitialAdmission={consultation.consultation_type === 'inpatient_initial'}
              readOnly={true}
            />
          )}
        </div>
      </main>
    </div>
  );
}
