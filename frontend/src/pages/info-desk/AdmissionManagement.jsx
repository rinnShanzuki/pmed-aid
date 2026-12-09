import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useRealtimeSync } from '../../contexts/RealtimeSyncContext';
import { Search, Plus, X, BedDouble, LogOut as DischargeIcon, FileText, CalendarDays, UserCheck, AlertTriangle, ArrowRightLeft, Ambulance } from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import TransferModals from '../../components/common/TransferModals';
import IcdCodeAutoField from '../../components/common/IcdCodeAutoField';
import { useAuth } from '../../hooks/useAuth';
import { validatePersonName, validateDateOfBirth, validateAge, validatePhoneNumber } from '../../utils/validation';
import {
  CONTRAPTION_OPTIONS,
  OUT_CLEARANCE_DEPARTMENTS,
  IN_EQUIPMENT_ITEMS,
  CONDITION_ON_DISCHARGE_OPTIONS,
  DISCHARGE_DISPOSITION_OPTIONS,
  computeDaysInHospital,
  openAdmissionSlipPrint,
  openDischargeDocumentsPrint,
} from '../../utils/hospitalFormPrints';

const sectionLabel = { fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 16 };
const lbl = { display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--label-color, #334155)', marginBottom: 8 };
const inp = { width: '100%', padding: '11px 14px', border: '1px solid var(--input-border, #cbd5e1)', borderRadius: 8, fontSize: '0.9rem', boxSizing: 'border-box', background: 'var(--input-bg, #fff)', color: 'var(--text-main, #0f172a)', transition: 'border-color 0.2s', outline: 'none' };
const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const modalBox = { background: 'var(--modal-bg, #fff)', color: 'var(--text-main, #0f172a)', borderRadius: 16, width: '100%', maxWidth: 580, maxHeight: '90vh', overflow: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)', border: '1px solid var(--modal-border, rgba(226, 232, 240, 0.8))' };

const PRESCRIPTION_CSS = `
/* --- Screen preview wrapper --- */
.rx-doc-wrapper { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 24px; background: #eef1f5; min-height: 100vh; font-family: "Segoe UI", Roboto, -apple-system, sans-serif; }
.rx-doc-status { padding: 40px; text-align: center; color: #445; font-family: "Segoe UI", Roboto, sans-serif; }
.rx-doc-status--error { color: #b02a2a; }
.rx-doc-toolbar { width: 100%; max-width: 720px; display: flex; justify-content: flex-end; }
.rx-doc-print-btn { background: #12213a; color: #fff; border: none; border-radius: 6px; padding: 10px 20px; font-size: 14px; font-weight: 600; cursor: pointer; letter-spacing: 0.02em; }
.rx-doc-print-btn:hover { background: #1c3358; }
/* --- The printable page itself (A4-proportioned) --- */
.rx-doc-page { width: 720px; max-width: 100%; background: #fff; box-shadow: 0 2px 16px rgba(18, 33, 58, 0.12); padding: 48px 56px 40px; color: #17233a; box-sizing: border-box; }
.rx-doc-header { text-align: center; border-bottom: 2px solid #12213a; padding-bottom: 16px; margin-bottom: 22px; }
.rx-doc-hospital-name { font-family: Georgia, "Times New Roman", serif; font-size: 24px; font-weight: 700; letter-spacing: 0.02em; color: #12213a; margin-bottom: 4px; }
.rx-doc-hospital-meta { font-size: 13px; font-weight: 600; color: #0284c7; margin-bottom: 3px; }
.rx-doc-hospital-address { font-size: 11.5px; color: #5a6478; margin-bottom: 12px; }
.rx-doc-title-badge-wrapper { text-align: center; width: 100%; display: flex; justify-content: center; margin-top: 8px; }
.rx-doc-type-badge { display: inline-block; font-size: 13px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: #12213a; background: #f1f5f9; padding: 5px 20px; border-radius: 9999px; border: 1.5px solid #cbd5e1; }
.rx-doc-patient-info { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; margin-bottom: 26px; font-size: 13.5px; }
.rx-doc-label { display: block; text-transform: uppercase; font-size: 10.5px; letter-spacing: 0.06em; color: #8892a3; margin-bottom: 2px; }
.rx-doc-value { display: block; font-weight: 600; color: #17233a; }
.rx-doc-section-title { font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; color: #12213a; border-bottom: 1px solid #d7dce5; padding-bottom: 6px; margin: 0 0 12px; }
.rx-doc-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 30px; }
.rx-doc-table th { text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #5a6478; border-bottom: 1px solid #12213a; padding: 6px 8px; }
.rx-doc-table td { padding: 9px 8px; border-bottom: 1px solid #e7eaf0; vertical-align: top; }
.rx-doc-med-name { font-weight: 700; }
/* --- QR block --- */
.rx-doc-qr-section { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 22px 20px; border: 1px dashed #b9c1d0; border-radius: 8px; margin-bottom: 28px; }
.rx-doc-qr-img { width: 160px; height: 160px; image-rendering: pixelated; }
.rx-doc-qr-caption { max-width: 360px; font-size: 12px; color: #5a6478; margin-top: 12px; line-height: 1.5; }
.rx-doc-footer { display: flex; justify-content: flex-end; }
.rx-doc-signature-line { display: flex; flex-direction: column; align-items: center; border-top: 1px solid #17233a; padding-top: 6px; width: 220px; font-size: 13px; font-weight: 600; }
.rx-doc-signature-label { font-size: 10.5px; font-weight: 400; text-transform: uppercase; letter-spacing: 0.05em; color: #8892a3; margin-top: 2px; }
@media print {
  @page { size: A4; margin: 0; }
  body { background: #fff; margin: 0; padding: 12mm 16mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .rx-doc-toolbar { display: none; }
  .rx-doc-wrapper { background: #fff; padding: 0; min-height: 0; display: block; }
  .rx-doc-page { box-shadow: none; width: 100%; padding: 0; margin: 0; }
}
`;

const PATIENT_CATEGORIES = [
  'PhilHealth',
  'Non-PhilHealth',
  'Senior Citizen',
  'PWD',
  'Pedia'
];
const PATIENT_FORM_DRAFT_KEY = 'pmed_er_patient_form_draft_v1';

const EMPTY_PATIENT_FORM = {
  first_name: '',
  last_name: '',
  age: '',
  gender: 'male',
  category_of_patient: 'PhilHealth',
  address: '',
  contact_number: '',
  occupation: '',
  date_of_birth: '',
  place_of_birth: '',
  civil_status: 'single',
  religion: 'Roman Catholic',
  nationality: 'Filipino',
  next_of_kin: '',
  relationship: 'Spouse',
  emergency_contact_address: '',
};

function hasPatientDraftContent(form) {
  if (!form) return false;
  return Boolean(
    form.first_name?.trim() ||
    form.last_name?.trim() ||
    form.date_of_birth ||
    form.contact_number?.trim() ||
    form.address?.trim() ||
    form.occupation?.trim() ||
    form.place_of_birth?.trim() ||
    form.next_of_kin?.trim() ||
    form.emergency_contact_address?.trim()
  );
}

function readStoredPatientDraft() {
  try {
    const raw = localStorage.getItem(PATIENT_FORM_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.patientForm || !hasPatientDraftContent(parsed.patientForm)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function AdmissionManagement() {
  const { user } = useAuth();
  const { on, off } = useRealtimeSync();
  const [admissions, setAdmissions] = useState([]);
  const [consultations, setConsultations] = useState([]);
  const [patients, setPatients] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [nurses, setNurses] = useState([]);
  const [todayDoctorInfo, setTodayDoctorInfo] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [sortOption, setSortOption] = useState('recent-old');
  const [dateFilter, setDateFilter] = useState('');
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') || 'pending_admissions';
  }); // pending_admissions, admitted, rounds, discharged
  const [loading, setLoading] = useState(true);
  const [tabCounts, setTabCounts] = useState({
    pending_admissions: 0,
    admitted: 0,
    rounds: 0,
    discharged: 0
  });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    setCurrentPage(1);
  }, [search, dateFilter, activeTab, sortOption]);

  const [modal, setModal] = useState(null); // 'direct-search', 'direct-patient-form', 'direct-assign-room', 'pending-assign-room', 'discharge-process'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [dischargeData, setDischargeData] = useState(null);
  const [dischargeForm, setDischargeForm] = useState({
    final_diagnosis: '',
    condition_at_discharge: 'Improved',
    discharge_disposition: 'Discharged',
    icd_code: '',
    complication: '',
    surgical_procedure: '',
    follow_up_date: '',
    follow_up_instructions: '',
    discharge_summary: '',
    out_clearance: { nurse_station: false, radiology: false, laboratory: false, cashier: false, records: false },
    in_equipment: { bedpan_urinal: false, kidney_basin: false, basin: false, bed_sheet: false, ice_cap: false, patient_cap: false },
    philhealth_status: '',
    checked_by: '',
    remarks: '',
  });
  const [transferModal, setTransferModal] = useState({ mode: null, admission: null });

  // Direct Admission / ER Intake Form State
  const [patientForm, setPatientForm] = useState(EMPTY_PATIENT_FORM);
  const [savedDraft, setSavedDraft] = useState(() => readStoredPatientDraft());

  // Persist Patient Admission Form draft whenever edited so accidental Back/Close never loses typed fields
  useEffect(() => {
    if (modal !== 'direct-patient-form') return;
    if (!hasPatientDraftContent(patientForm)) return;
    const draftPayload = {
      selectedPatient,
      patientForm,
      updatedAt: Date.now(),
    };
    try {
      localStorage.setItem(PATIENT_FORM_DRAFT_KEY, JSON.stringify(draftPayload));
      setSavedDraft(draftPayload);
    } catch {
      /* ignore storage quota */
    }
  }, [modal, patientForm, selectedPatient]);

  function clearPatientDraft() {
    try {
      localStorage.removeItem(PATIENT_FORM_DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setSavedDraft(null);
    setPatientForm(EMPTY_PATIENT_FORM);
  }

  // Room & Care Assignment Form State
  const [admissionForm, setAdmissionForm] = useState({
    room_id: '',
    bed_id: '',
    attending_doctor_id: '',
    assigned_nurse_id: '',
    status: 'admitted',
    admission_entry_type: 'er_standard',
    watcher_count: 1,
    oxygen_required: false,
    consent_signed: true,
    philhealth_nbb: false,
    refusal_reason: '',
    notes: '',
    admitting_diagnosis: '',
    side_drip: '',
    contraptions: { items: [], o2_lpm: '', others: '' },
    special_endorsement: '',
  });

  async function fetchData(overrideTab) {
    const currentTab = overrideTab || activeTab;
    setLoading(true);
    try {
      const [pend, adm, roundsRes, dis] = await Promise.all([
        api.get('/consultations', { params: { admission_required: true, pending_admission: true } }),
        api.get('/admissions', { params: { status: 'active_ward' } }),
        api.get('/consultations', { params: { status: 'waiting,in_session', consultation_type: 'inpatient_initial,inpatient_followup' } }),
        api.get('/admissions', { params: { status: 'discharged' } })
      ]);

      const pendingData = pend.data.data || [];
      const admittedData = adm.data.data || [];
      const roundsData = roundsRes.data.data || [];
      const dischargedData = dis.data.data || [];

      setTabCounts({
        pending_admissions: pendingData.length,
        admitted: admittedData.length,
        rounds: roundsData.length,
        discharged: dischargedData.length
      });

      if (currentTab === 'pending_admissions') setConsultations(pendingData);
      else if (currentTab === 'admitted') setAdmissions(admittedData);
      else if (currentTab === 'rounds') setConsultations(roundsData);
      else if (currentTab === 'discharged') setAdmissions(dischargedData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function fetchDropdowns() {
    try {
      const [pRes, rRes, dRes, nRes, schedRes] = await Promise.all([
        api.get('/patients', { params: { status: 'active' } }),
        api.get('/rooms/available'),
        api.get('/users', { params: { role: 'doctor' } }),
        api.get('/users', { params: { role: 'nurse' } }),
        api.get('/doctor-schedules/today').catch(() => ({ data: { data: null } }))
      ]);
      setPatients(pRes.data.data || []);
      setRooms(rRes.data.data || []);
      setDoctors(dRes.data.data || []);
      setNurses(nRes.data.data || []);
      setTodayDoctorInfo(schedRes.data?.data || null);
    } catch (err) {
      console.error(err);
    }
  }

  useEffect(() => {
    fetchData();
    fetchDropdowns();

    const handleAdmissionCreated = () => {
      fetchData();
      fetchDropdowns();
    };
    const handleConsultationCreated = () => {
      fetchData();
    };

    on('admission:created', handleAdmissionCreated);
    on('admission:discharged', handleAdmissionCreated);
    on('admission:room_transferred', handleAdmissionCreated);
    on('admission:external_transferred', handleAdmissionCreated);
    on('doctor_schedule:updated', fetchDropdowns);
    on('consultation:created', handleConsultationCreated);
    on('consultation:updated', handleConsultationCreated);
    on('consultation:admission_requested', handleConsultationCreated);

    return () => {
      off('admission:created', handleAdmissionCreated);
      off('admission:discharged', handleAdmissionCreated);
      off('admission:room_transferred', handleAdmissionCreated);
      off('admission:external_transferred', handleAdmissionCreated);
      off('doctor_schedule:updated', fetchDropdowns);
      off('consultation:created', handleConsultationCreated);
      off('consultation:updated', handleConsultationCreated);
      off('consultation:admission_requested', handleConsultationCreated);
    };
  }, [activeTab]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['pending_admissions', 'admitted', 'rounds', 'discharged'].includes(tabParam)) {
      setActiveTab(tabParam);
      fetchData(tabParam);
    }
  }, [location.search]);

  // Only Inpatient / ER / Ward doctors for admission
  const inpatientDoctors = doctors.filter((d) => {
    const dept = (d.department || '').toLowerCase();
    const email = (d.email || '').toLowerCase();
    const name = `${d.first_name || ''} ${d.last_name || ''}`.toLowerCase();

    if (dept.includes('opd') && !dept.includes('admin')) return false;

    // Only allow Inpatient Ward / ER doctors
    return (
      dept.includes('inpatient') ||
      dept.includes('ward') ||
      dept.includes('er') ||
      dept.includes('admission') ||
      email.includes('sulit') ||
      email.includes('gonzales') ||
      email.includes('sonio') ||
      email.includes('tesnado') ||
      name.includes('sulit') ||
      name.includes('gonzales') ||
      name.includes('mizpah') ||
      name.includes('sonio') ||
      name.includes('fatima') ||
      name.includes('tesnado')
    );
  });

  // ── DIRECT ADMISSION MODAL FLOW ──
  function openDirectAdmission() {
    setPatientSearch('');
    setSavedDraft(readStoredPatientDraft());
    setError('');
    setModal('direct-search');
  }

  function resumePatientDraft() {
    const draft = savedDraft || readStoredPatientDraft();
    if (!draft) return;
    setSelectedPatient(draft.selectedPatient || { isNew: true });
    setPatientForm({ ...EMPTY_PATIENT_FORM, ...draft.patientForm });
    setError('');
    setModal('direct-patient-form');
  }

  function startNewPatientAdmission() {
    const draft = savedDraft || readStoredPatientDraft();
    // Preserve draft if the user accidentally went back from a new-patient form
    if (draft?.selectedPatient?.isNew && hasPatientDraftContent(draft.patientForm)) {
      setSelectedPatient({ isNew: true });
      setPatientForm({ ...EMPTY_PATIENT_FORM, ...draft.patientForm });
      setError('');
      setModal('direct-patient-form');
      return;
    }

    const parts = patientSearch.trim().split(/\s+/);
    const firstName = parts[0] || '';
    const lastName = parts.slice(1).join(' ') || '';
    setPatientForm({
      ...EMPTY_PATIENT_FORM,
      first_name: firstName,
      last_name: lastName,
    });
    setSelectedPatient({ isNew: true });
    setError('');
    setModal('direct-patient-form');
  }

  function selectSearchedPatientForAdmission(patient) {
    const draft = savedDraft || readStoredPatientDraft();
    // Preserve draft edits if re-selecting the same patient after accidental Back/Close
    if (draft?.selectedPatient?.id && String(draft.selectedPatient.id) === String(patient.id)) {
      setSelectedPatient(patient);
      setPatientForm({ ...EMPTY_PATIENT_FORM, ...draft.patientForm });
      setError('');
      setModal('direct-patient-form');
      return;
    }

    setSelectedPatient(patient);
    setPatientForm({
      ...EMPTY_PATIENT_FORM,
      first_name: patient.first_name || '',
      last_name: patient.last_name || '',
      age: patient.age || '',
      gender: patient.gender || 'male',
      category_of_patient: PATIENT_CATEGORIES.includes(patient.category_of_patient) ? patient.category_of_patient : 'PhilHealth',
      address: patient.address || '',
      contact_number: patient.contact_number || '',
      occupation: patient.occupation || '',
      date_of_birth: patient.date_of_birth ? patient.date_of_birth.split('T')[0] : '',
      place_of_birth: patient.place_of_birth || '',
      civil_status: patient.civil_status || 'single',
      religion: patient.religion || 'Roman Catholic',
      nationality: patient.nationality || 'Filipino',
      next_of_kin: patient.next_of_kin || '',
      relationship: patient.relationship || 'Spouse',
      emergency_contact_address: patient.emergency_contact_address || '',
    });
    setError('');
    setModal('direct-patient-form');
  }

  function handleDobChange(dob) {
    let calculatedAge = patientForm.age;
    if (dob) {
      const birthDate = new Date(dob);
      const diffMs = Date.now() - birthDate.getTime();
      const ageDate = new Date(diffMs);
      calculatedAge = Math.abs(ageDate.getUTCFullYear() - 1970);
    }
    setPatientForm({ ...patientForm, date_of_birth: dob, age: calculatedAge });
  }

  function getDefaultRoomAndBed(ageVal) {
    const numAge = ageVal !== '' && ageVal !== null && ageVal !== undefined ? Number(ageVal) : null;
    const preferredRoom = (numAge !== null && numAge <= 18
      ? rooms.find((r) => r.room_type === 'pedia_ward' && (r.beds || []).some((b) => !b.is_occupied))
      : null) || rooms[0];
    const firstFreeBed = preferredRoom && !preferredRoom.is_flexible
      ? (preferredRoom.beds || []).find((b) => !b.is_occupied)
      : null;
    return {
      room_id: preferredRoom ? preferredRoom.id : '',
      bed_id: firstFreeBed ? firstFreeBed.id : '',
    };
  }

  function buildInitialAdmissionForm({ age, category, notes = '', diagnosis = '' }) {
    const scheduledDoc = todayDoctorInfo?.primaryDoctor;
    const defaultDoc = (scheduledDoc && inpatientDoctors.find((d) => String(d.id) === String(scheduledDoc.id))) || scheduledDoc || inpatientDoctors[0];
    const { room_id, bed_id } = getDefaultRoomAndBed(age);
    const numAge = age !== '' && age !== null && age !== undefined ? Number(age) : null;
    return {
      room_id,
      bed_id,
      attending_doctor_id: defaultDoc ? defaultDoc.id : '',
      assigned_nurse_id: null,
      status: 'admitted',
      admission_entry_type: 'er_standard',
      watcher_count: 1,
      oxygen_required: false,
      consent_signed: true,
      philhealth_nbb: category === 'PhilHealth',
      refusal_reason: '',
      notes,
      admitting_diagnosis: diagnosis,
      side_drip: '',
      contraptions: { items: [], o2_lpm: '', others: '' },
      special_endorsement: '',
    };
  }

  function handleRoomSelectChange(nextRoomId) {
    const targetRoom = rooms.find((r) => String(r.id) === String(nextRoomId));
    const firstFreeBed = targetRoom && !targetRoom.is_flexible
      ? (targetRoom.beds || []).find((b) => !b.is_occupied)
      : null;
    setAdmissionForm((prev) => ({
      ...prev,
      room_id: nextRoomId,
      bed_id: firstFreeBed ? firstFreeBed.id : '',
    }));
  }

  async function handleProceedToEr() {
    const errMsg =
      validatePersonName(patientForm.first_name, 'First name') ||
      validatePersonName(patientForm.last_name, 'Last name') ||
      validateDateOfBirth(patientForm.date_of_birth, { required: true }) ||
      validateAge(patientForm.age, { required: false }) ||
      validatePhoneNumber(patientForm.contact_number, { required: false }) ||
      (patientForm.next_of_kin?.trim() ? validatePersonName(patientForm.next_of_kin, 'Next of kin name') : null);
    if (errMsg) {
      setError(errMsg);
      return;
    }

    const scheduledDoc = todayDoctorInfo?.primaryDoctor;
    if (!scheduledDoc?.id) {
      setError('No attending physician is scheduled or on duty for today yet. Ask the duty doctor to activate their schedule in the Doctor Portal.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      let patientId = selectedPatient?.id;
      const pData = {
        first_name: patientForm.first_name,
        last_name: patientForm.last_name,
        date_of_birth: patientForm.date_of_birth,
        gender: patientForm.gender,
        age: patientForm.age ? parseInt(patientForm.age, 10) : null,
        category_of_patient: patientForm.category_of_patient,
        address: patientForm.address,
        contact_number: patientForm.contact_number,
        occupation: patientForm.occupation,
        place_of_birth: patientForm.place_of_birth,
        civil_status: patientForm.civil_status,
        religion: patientForm.religion,
        nationality: patientForm.nationality,
        next_of_kin: patientForm.next_of_kin,
        relationship: patientForm.relationship,
        emergency_contact_address: patientForm.emergency_contact_address,
        patient_type: 'pending_admission',
      };

      if (selectedPatient?.isNew || !patientId) {
        const createRes = await api.post('/patients', { ...pData, status: 'active' });
        patientId = createRes.data.data.id;
      } else {
        await api.put(`/patients/${patientId}`, pData);
      }

      await api.post('/consultations', {
        patient_id: patientId,
        doctor_id: scheduledDoc.id,
        consultation_type: 'inpatient_initial',
        department: 'ER',
      });

      const docTitle = `${scheduledDoc.first_name?.startsWith('Dr.') ? '' : 'Dr. '}${scheduledDoc.first_name} ${scheduledDoc.last_name}`.trim();
      setSuccess(`Patient proceeded to ER and queued under ${docTitle} (Today's Scheduled Physician).`);
      clearPatientDraft();
      setModal(null);
      setSelectedPatient(null);
      setActiveTab('rounds');
      navigate('/info-desk/admissions?tab=rounds', { replace: true });
      fetchData('rounds');
      fetchDropdowns();
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to queue patient to ER.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmitDirectAdmission(e) {
    e.preventDefault();
    const needsRoom = admissionForm.status === 'admitted';
    if (needsRoom && !admissionForm.room_id) {
      setError('Please select an available room.');
      return;
    }
    const selectedRoomObj = rooms.find((r) => String(r.id) === String(admissionForm.room_id));
    if (needsRoom && selectedRoomObj && !selectedRoomObj.is_flexible && (selectedRoomObj.beds || []).length > 0 && !admissionForm.bed_id) {
      setError('Please select an available bed in this room.');
      return;
    }
    if (!admissionForm.attending_doctor_id) {
      setError('Please select an attending doctor.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      let patientId = selectedPatient?.id;
      const targetPatientType = admissionForm.status === 'admitted' ? 'admitted' : admissionForm.status === 'observation' ? 'pending_admission' : 'none';

      if (selectedPatient?.isNew || !patientId) {
        const pData = {
          first_name: patientForm.first_name,
          last_name: patientForm.last_name,
          date_of_birth: patientForm.date_of_birth,
          gender: patientForm.gender,
          age: patientForm.age ? parseInt(patientForm.age) : null,
          category_of_patient: patientForm.category_of_patient,
          address: patientForm.address,
          contact_number: patientForm.contact_number,
          occupation: patientForm.occupation,
          place_of_birth: patientForm.place_of_birth,
          civil_status: patientForm.civil_status,
          religion: patientForm.religion,
          nationality: patientForm.nationality,
          next_of_kin: patientForm.next_of_kin,
          relationship: patientForm.relationship,
          emergency_contact_address: patientForm.emergency_contact_address,
          patient_type: targetPatientType,
          status: 'active'
        };
        const createRes = await api.post('/patients', pData);
        patientId = createRes.data.data.id;
      } else {
        await api.put(`/patients/${patientId}`, {
          first_name: patientForm.first_name,
          last_name: patientForm.last_name,
          date_of_birth: patientForm.date_of_birth,
          gender: patientForm.gender,
          age: patientForm.age ? parseInt(patientForm.age) : null,
          category_of_patient: patientForm.category_of_patient,
          address: patientForm.address,
          contact_number: patientForm.contact_number,
          occupation: patientForm.occupation,
          place_of_birth: patientForm.place_of_birth,
          civil_status: patientForm.civil_status,
          religion: patientForm.religion,
          nationality: patientForm.nationality,
          next_of_kin: patientForm.next_of_kin,
          relationship: patientForm.relationship,
          emergency_contact_address: patientForm.emergency_contact_address,
          patient_type: targetPatientType
        });
      }

      await api.post('/admissions', {
        patient_id: patientId,
        room_id: needsRoom ? admissionForm.room_id : null,
        bed_id: needsRoom && admissionForm.bed_id ? admissionForm.bed_id : null,
        attending_doctor_id: admissionForm.attending_doctor_id,
        assigned_nurse_id: admissionForm.assigned_nurse_id || null,
        status: admissionForm.status,
        admission_entry_type: admissionForm.admission_entry_type,
        watcher_count: Number(admissionForm.watcher_count) || 1,
        oxygen_required: Boolean(admissionForm.oxygen_required),
        consent_signed: Boolean(admissionForm.consent_signed),
        philhealth_nbb: Boolean(admissionForm.philhealth_nbb),
        refusal_reason: admissionForm.status === 'refused' ? admissionForm.refusal_reason : null,
        notes: admissionForm.notes || admissionForm.admitting_diagnosis || null,
        side_drip: admissionForm.side_drip || null,
        contraptions: admissionForm.contraptions || null,
        special_endorsement: admissionForm.special_endorsement || null,
        category_of_patient: patientForm.category_of_patient,
        occupation: patientForm.occupation || null,
        place_of_birth: patientForm.place_of_birth || null,
        religion: patientForm.religion || null,
        nationality: patientForm.nationality || 'Filipino',
        next_of_kin: patientForm.next_of_kin || null,
        relationship: patientForm.relationship || null,
        emergency_contact_address: patientForm.emergency_contact_address || null
      });

      setSuccess(
        admissionForm.status === 'observation'
          ? 'Patient placed under ER observation.'
          : admissionForm.status === 'refused'
            ? 'Refusal for admission recorded.'
            : 'Patient directly admitted successfully!'
      );
      setModal(null);
      setSelectedPatient(null);
      setActiveTab('admitted');
      navigate('/info-desk/admissions?tab=admitted', { replace: true });
      fetchData('admitted');
      fetchDropdowns();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Direct admission failed.');
    } finally {
      setIsSubmitting(false);
    }
  }

  // ── PENDING ADMISSION MODAL FLOW ──
  function openAssignRoomForPending(consultation) {
    setSelectedConsultation(consultation);
    const p = consultation.patient || {};

    setPatientForm({
      first_name: p.first_name || '',
      last_name: p.last_name || '',
      age: p.age || '',
      gender: p.gender || 'male',
      category_of_patient: PATIENT_CATEGORIES.includes(p.category_of_patient) ? p.category_of_patient : 'PhilHealth',
      address: p.address || '',
      contact_number: p.contact_number || '',
      occupation: p.occupation || '',
      date_of_birth: p.date_of_birth ? p.date_of_birth.split('T')[0] : '',
      place_of_birth: p.place_of_birth || '',
      civil_status: p.civil_status || 'single',
      religion: p.religion || 'Roman Catholic',
      nationality: p.nationality || 'Filipino',
      next_of_kin: p.next_of_kin || '',
      relationship: p.relationship || 'Spouse',
      emergency_contact_address: p.emergency_contact_address || ''
    });

    const scheduledDoc = todayDoctorInfo?.primaryDoctor;
    const assignedDoctorId = consultation.doctor_id || scheduledDoc?.id || '';
    setAdmissionForm({
      ...buildInitialAdmissionForm({
        age: p.age,
        category: PATIENT_CATEGORIES.includes(p.category_of_patient) ? p.category_of_patient : 'PhilHealth',
        notes: consultation.notes || '',
        diagnosis: consultation.diagnosis || '',
      }),
      attending_doctor_id: assignedDoctorId,
    });

    setError('');
    setModal('pending-assign-room');
  }

  async function handleSubmitPendingAdmission(e) {
    e.preventDefault();
    if (!admissionForm.room_id) {
      setError('Please select an available room.');
      return;
    }
    const selectedRoomObj = rooms.find((r) => String(r.id) === String(admissionForm.room_id));
    if (selectedRoomObj && !selectedRoomObj.is_flexible && (selectedRoomObj.beds || []).length > 0 && !admissionForm.bed_id) {
      setError('Please select an available bed in this room.');
      return;
    }
    if (!admissionForm.attending_doctor_id) {
      setError('Please select an attending doctor.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await api.post('/admissions', {
        patient_id: selectedConsultation.patient_id,
        room_id: admissionForm.room_id,
        bed_id: admissionForm.bed_id || null,
        attending_doctor_id: admissionForm.attending_doctor_id,
        assigned_nurse_id: admissionForm.assigned_nurse_id || null,
        status: 'admitted',
        admission_entry_type: admissionForm.admission_entry_type,
        watcher_count: Number(admissionForm.watcher_count) || 1,
        oxygen_required: Boolean(admissionForm.oxygen_required),
        consent_signed: Boolean(admissionForm.consent_signed),
        philhealth_nbb: Boolean(admissionForm.philhealth_nbb),
        notes: admissionForm.notes,
        side_drip: admissionForm.side_drip || null,
        contraptions: admissionForm.contraptions || null,
        special_endorsement: admissionForm.special_endorsement || null,
        consultation_id: selectedConsultation.id,
        category_of_patient: patientForm.category_of_patient,
        occupation: patientForm.occupation || null,
        place_of_birth: patientForm.place_of_birth || null,
        religion: patientForm.religion || null,
        nationality: patientForm.nationality || 'Filipino',
        next_of_kin: patientForm.next_of_kin || null,
        relationship: patientForm.relationship || null,
        emergency_contact_address: patientForm.emergency_contact_address || null
      });

      setSuccess('Patient admitted successfully!');
      setModal(null);
      setSelectedConsultation(null);
      setActiveTab('admitted');
      navigate('/info-desk/admissions?tab=admitted', { replace: true });
      fetchData('admitted');
      fetchDropdowns();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Admission failed.');
    } finally {
      setIsSubmitting(false);
    }
  }

  // ── ADMISSION SLIP PRINT ──
  async function handlePrintAdmissionSlip(adm) {
    try {
      const [consRes, rxRes] = await Promise.all([
        api.get('/consultations', { params: { admission_id: adm.id, include_opd: 'true' } }),
        api.get('/prescriptions', { params: { admission_id: adm.id, type: 'in_hospital' } }),
      ]);
      const consults = consRes.data?.data || [];
      const latestWithOrders = [...consults].reverse().find((c) => c.doctor_orders) || consults[consults.length - 1] || null;
      const meds = (rxRes.data?.data || []).flatMap((rx) => rx.items || []).filter((i) => i.status === 'active');
      openAdmissionSlipPrint({
        admission: adm,
        consultation: latestWithOrders,
        medications: meds,
        doctorOrders: latestWithOrders?.doctor_orders || null,
      });
    } catch (err) {
      setError('Failed to prepare Admission Slip printout.');
    }
  }

  // ── DISCHARGE PROCESS ──
  async function openDischargeProcess(adm) {
    try {
      const { data } = await api.get('/prescriptions', { params: { admission_id: adm.id, type: 'discharge' } });
      const dischargePrescription = data.data && data.data.length > 0 ? data.data[0] : null;
      const existingSlip = adm.discharge_slip_data || {};
      const staffName = user ? `${user.first_name || ''} ${user.last_name || ''}`.trim() : 'Information Desk';

      setDischargeForm({
        final_diagnosis: adm.final_diagnosis || adm.diagnosis || '',
        condition_at_discharge: adm.condition_at_discharge || 'Improved',
        discharge_disposition: adm.discharge_disposition || 'Discharged',
        icd_code: adm.icd_code || adm.source_icd_rvu_code || '',
        complication: adm.complication || '',
        surgical_procedure: adm.surgical_procedure || '',
        follow_up_date: adm.follow_up_date ? new Date(adm.follow_up_date).toISOString().split('T')[0] : '',
        follow_up_instructions: adm.follow_up_instructions || '',
        discharge_summary: adm.discharge_summary || adm.discharge_notes || '',
        out_clearance: {
          nurse_station: Boolean(existingSlip.out_clearance?.nurse_station),
          radiology: Boolean(existingSlip.out_clearance?.radiology),
          laboratory: Boolean(existingSlip.out_clearance?.laboratory),
          cashier: Boolean(existingSlip.out_clearance?.cashier),
          records: Boolean(existingSlip.out_clearance?.records),
        },
        in_equipment: {
          bedpan_urinal: Boolean(existingSlip.in_equipment?.bedpan_urinal),
          kidney_basin: Boolean(existingSlip.in_equipment?.kidney_basin),
          basin: Boolean(existingSlip.in_equipment?.basin),
          bed_sheet: Boolean(existingSlip.in_equipment?.bed_sheet),
          ice_cap: Boolean(existingSlip.in_equipment?.ice_cap),
          patient_cap: Boolean(existingSlip.in_equipment?.patient_cap),
        },
        philhealth_status: existingSlip.philhealth_status || (adm.philhealth_nbb ? 'PhilHealth NBB' : 'Non-NBB / Self-Pay'),
        checked_by: existingSlip.checked_by || staffName,
        remarks: existingSlip.remarks || '',
      });
      setDischargeData({ admission: adm, prescription: dischargePrescription });
      setModal('discharge-process');
    } catch (err) {
      setError('Failed to fetch discharge details.');
    }
  }

  async function confirmAndPrintDischarge() {
    setIsSubmitting(true);
    try {
      const adm = dischargeData.admission;
      const isAlreadyDischarged = adm.status === 'discharged' || adm.status === 'transferred';
      const slipPayload = {
        out_clearance: dischargeForm.out_clearance,
        in_equipment: dischargeForm.in_equipment,
        philhealth_status: dischargeForm.philhealth_status,
        checked_by: dischargeForm.checked_by,
        remarks: dischargeForm.remarks,
      };
      const dischargeBody = {
        final_diagnosis: dischargeForm.final_diagnosis,
        condition_at_discharge: dischargeForm.condition_at_discharge,
        discharge_disposition: dischargeForm.discharge_disposition,
        icd_code: dischargeForm.icd_code,
        complication: dischargeForm.complication,
        surgical_procedure: dischargeForm.surgical_procedure,
        follow_up_date: dischargeForm.follow_up_date || null,
        follow_up_instructions: dischargeForm.follow_up_instructions,
        discharge_summary: dischargeForm.discharge_summary,
        discharge_slip_data: slipPayload,
      };

      let updatedAdm = { ...adm, ...dischargeBody };
      let qrCodeStr = '';

      if (isAlreadyDischarged) {
        await api.put(`/admissions/${adm.id}`, dischargeBody);
        const qrRes = await api.get(`/qr-codes/patient/${adm.patient_id}`);
        const qr = (qrRes.data?.data || []).find((q) => q.admission_id === adm.id && q.type === 'discharge');
        qrCodeStr = qr?.code || '';
      } else {
        const dischargeRes = await api.post(`/admissions/${adm.id}/discharge`, dischargeBody);
        updatedAdm = { ...adm, ...(dischargeRes.data?.data?.admission || {}), ...dischargeBody };
        qrCodeStr = dischargeRes.data?.data?.discharge_qr_code || '';
        if (!qrCodeStr) {
          const qrRes = await api.get(`/qr-codes/patient/${adm.patient_id}`);
          const qr = (qrRes.data?.data || []).find((q) => q.admission_id === adm.id && q.type === 'discharge');
          qrCodeStr = qr?.code || '';
        }
      }

      openDischargeDocumentsPrint({
        admission: updatedAdm,
        prescription: dischargeData.prescription,
        qrCodeStr,
        checkedByName: dischargeForm.checked_by,
      });

      setSuccess(isAlreadyDischarged
        ? 'Updated discharge forms & reprinted Discharge Package!'
        : 'Discharge finalized, room released, and Home Med / Discharge / Face Sheet printed!');
      setModal(null);
      fetchData();
      fetchDropdowns();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to process discharge.');
    } finally {
      setIsSubmitting(false);
    }
  }

  // ── FILTERING & SORTING ──
  const displayList = activeTab === 'admitted' || activeTab === 'discharged' ? admissions : consultations;

  const filteredPatients = patients.filter((p) => {
    if (!patientSearch.trim()) return false;
    const name = `${p.first_name} ${p.last_name}`.toLowerCase();
    return name.includes(patientSearch.toLowerCase());
  });

  const filtered = displayList.filter((item) => {
    let matchSearch = true;
    if (search) {
      const name = `${item.patient?.first_name || ''} ${item.patient?.last_name || ''}`.toLowerCase();
      matchSearch = name.includes(search.toLowerCase());
    }

    let matchDate = true;
    if (dateFilter === 'today') {
      const today = new Date().toDateString();
      const itemDate = new Date(item.admission_date || item.scheduled_time || item.created_at || 0).toDateString();
      matchDate = itemDate === today;
    }

    return matchSearch && matchDate;
  });

  const sortedAndFiltered = [...filtered].sort((a, b) => {
    const dateA = new Date(a.admission_date || a.scheduled_time || a.created_at || 0).getTime();
    const dateB = new Date(b.admission_date || b.scheduled_time || b.created_at || 0).getTime();
    const nameA = `${a.patient?.first_name || ''} ${a.patient?.last_name || ''}`.toLowerCase();
    const nameB = `${b.patient?.first_name || ''} ${b.patient?.last_name || ''}`.toLowerCase();
    const idA = a.id || 0;
    const idB = b.id || 0;

    switch (sortOption) {
      case 'old-recent':
        return dateA - dateB;
      case 'recent-old':
        return dateB - dateA;
      case 'a-z':
        return nameA.localeCompare(nameB);
      case 'z-a':
        return nameB.localeCompare(nameA);
      case 'id-asc':
        return idA - idB;
      case 'id-desc':
        return idB - idA;
      default:
        return dateB - dateA;
    }
  });

  const totalItems = sortedAndFiltered.length;
  const paginatedItems = sortedAndFiltered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <>
      {success && (
        <div style={{ padding: '12px 16px', background: '#dcfce7', color: '#166534', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>
          {success}
        </div>
      )}
      {error && (
        <div style={{ padding: '12px 16px', background: '#fee2e2', color: '#991b1b', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* ── Today's Duty Doctor Banner ── */}
      <div
        className="id-card"
        style={{
          marginBottom: 16,
          padding: '12px 18px',
          borderLeft: `4px solid ${todayDoctorInfo?.primaryDoctor ? '#10b981' : '#f59e0b'}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <UserCheck size={18} color={todayDoctorInfo?.primaryDoctor ? '#10b981' : '#f59e0b'} />
          <div style={{ fontSize: '0.88rem' }}>
            <span style={{ color: '#64748b', fontWeight: 600 }}>Today&apos;s Admission Doctor ({todayDoctorInfo?.date || 'Today'}): </span>
            {todayDoctorInfo?.primaryDoctor ? (
              <strong style={{ color: 'var(--text-main, #0f172a)' }}>
                {todayDoctorInfo.primaryDoctor.first_name?.startsWith('Dr.') ? '' : 'Dr. '}
                {todayDoctorInfo.primaryDoctor.first_name} {todayDoctorInfo.primaryDoctor.last_name}
                {todayDoctorInfo?.schedules?.[0]?.is_reliever ? ' (Reliever)' : ''}
              </strong>
            ) : (
              <strong style={{ color: '#d97706' }}>Not scheduled yet</strong>
            )}
          </div>
        </div>
        <button
          type="button"
          className="action-btn outline"
          onClick={() => navigate('/info-desk/doctor-schedule')}
          style={{ fontSize: '0.8rem', padding: '6px 12px' }}
        >
          <CalendarDays size={14} /> View Duty Roster
        </button>
      </div>

      <div className="id-card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', width: '100%' }}>
              {dateFilter === 'today' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#eff6ff', color: '#3b82f6', padding: '8px 14px', borderRadius: 8, fontSize: '0.88rem', fontWeight: 600, minHeight: 42 }}>
                  Showing Today Only
                  <button onClick={() => setDateFilter('')} style={{ background: 'transparent', border: 'none', color: '#3b82f6', cursor: 'pointer', padding: 0, display: 'flex' }}>
                    <X size={14} />
                  </button>
                </div>
              )}
              <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  placeholder="Search patient..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ padding: '10px 14px 10px 38px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', width: '100%', minHeight: 42, boxSizing: 'border-box', background: '#fff' }}
                />
              </div>
              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value)}
                style={{ padding: '10px 14px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', outline: 'none', background: '#fff', color: '#0f172a', minHeight: 42, flex: '1 1 170px', minWidth: 150, cursor: 'pointer' }}
              >
                <option value="recent-old">Sort by: Newest First</option>
                <option value="old-recent">Sort by: Oldest First</option>
                <option value="a-z">Sort by: Patient (A-Z)</option>
                <option value="z-a">Sort by: Patient (Z-A)</option>
                <option value="id-asc">Sort by: ID (Low to High)</option>
                <option value="id-desc">Sort by: ID (High to Low)</option>
              </select>

              <button className="action-btn primary" onClick={openDirectAdmission} style={{ background: '#2563eb' }}>
                <Plus size={16} /> Register to ER
              </button>
            </div>
          </div>

          <div className="id-tabs-row">
            {[
              { id: 'pending_admissions', label: 'Pending Admissions' },
              { id: 'admitted', label: 'Admitted' },
              { id: 'rounds', label: 'Consultation Queue' },
              { id: 'discharged', label: 'Discharged' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  navigate(`/info-desk/admissions?tab=${tab.id}`, { replace: true });
                }}
                className={`id-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              >
                {tab.label} {tabCounts[tab.id] !== undefined ? `(${tabCounts[tab.id]})` : ''}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 56, color: '#64748b' }}>
            Loading inpatient records...
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="id-empty-state">
            <div className="id-empty-icon-wrap">
              <BedDouble size={28} />
            </div>
            <h4 className="id-empty-title">
              {search || dateFilter ? 'No Matching Patient Records' : 'No Records in this Queue'}
            </h4>
            <p className="id-empty-subtitle">
              {activeTab === 'pending_admissions'
                ? 'Patients awaiting room assignment will appear here.'
                : activeTab === 'admitted'
                  ? 'Currently admitted patients occupying hospital beds will be listed here.'
                  : activeTab === 'rounds'
                    ? 'Subsequent doctor consultation rounds for admitted patients will be queued here.'
                    : 'Patients who have completed confinement and been discharged will appear here.'}
            </p>
          </div>
        ) : (
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  {activeTab === 'pending_admissions' && <th>Referring Doctor</th>}
                  {activeTab === 'pending_admissions' && <th>Clinical Notes</th>}

                  {['admitted', 'discharged'].includes(activeTab) && (
                    <th>{activeTab === 'discharged' ? 'Ward / Room' : 'Room'}</th>
                  )}
                  {['admitted', 'discharged'].includes(activeTab) && (
                    <th>{activeTab === 'discharged' ? 'Physician on Record' : 'Attending Doctor'}</th>
                  )}
                  {activeTab === 'admitted' && <th>Assigned Nurse</th>}

                  {activeTab === 'rounds' && <th>Room</th>}
                  {activeTab === 'rounds' && <th>Attending Doctor</th>}
                  {activeTab === 'rounds' && <th>Consultation Type</th>}

                  <th>Status / Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map((item) => (
                  <tr key={item.id}>
                    {/* Patient Column */}
                    <td>
                      <strong>
                        {item.patient?.first_name} {item.patient?.last_name}
                      </strong>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {item.category_of_patient || item.patient?.category_of_patient ? (
                          <span style={{ background: '#e0e7ff', color: '#3730a3', padding: '2px 6px', borderRadius: 4, fontWeight: 600, marginRight: 6, fontSize: '0.72rem' }}>
                            {item.category_of_patient || item.patient?.category_of_patient}
                          </span>
                        ) : null}
                        {item.patient?.gender ? item.patient.gender.charAt(0).toUpperCase() + item.patient.gender.slice(1) : ''}
                        {item.patient?.age ? ` • ${item.patient.age} yrs` : ''}
                      </div>
                    </td>

                    {/* Pending Admissions Columns */}
                    {activeTab === 'pending_admissions' && (
                      <>
                        <td>
                          {item.doctor ? (
                            <>
                              <div style={{ fontWeight: 600 }}>Dr. {item.doctor.first_name} {item.doctor.last_name}</div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{item.doctor.department || 'Inpatient / ER'}</div>
                            </>
                          ) : '—'}
                        </td>
                        <td>
                          <div style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.diagnosis || item.notes || <span style={{ color: '#94a3b8' }}>—</span>}
                          </div>
                        </td>
                      </>
                    )}

                    {/* Admitted & Discharged Columns */}
                    {['admitted', 'discharged'].includes(activeTab) && (
                      <>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-main, #1e293b)' }}>
                            {item.room?.room_number || (item.source_ward ? 'No bed recorded' : 'Unassigned')}
                            {item.bed?.bed_number ? ` • ${item.bed.bed_number}` : ''}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 2 }}>
                            <span>{item.room?.is_flexible ? 'Flexible Ward' : item.room?.room_type?.replace('_', ' ') || (item.source_ward ? `Source: ${item.source_ward}` : '')}</span>
                            {item.oxygen_required && <span style={{ background: '#fee2e2', color: '#dc2626', padding: '1px 5px', borderRadius: 4, fontWeight: 700, fontSize: '0.68rem' }}>O2</span>}
                            {item.philhealth_nbb && <span style={{ background: '#dcfce7', color: '#15803d', padding: '1px 5px', borderRadius: 4, fontWeight: 700, fontSize: '0.68rem' }}>NBB</span>}
                            {item.watcher_count > 1 && <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '1px 5px', borderRadius: 4, fontWeight: 600, fontSize: '0.68rem' }}>{item.watcher_count} Bantay</span>}
                          </div>
                        </td>
                        <td>
                          {item.doctor ? (
                            <>
                              <div style={{ fontWeight: 600 }}>Dr. {item.doctor.first_name} {item.doctor.last_name}</div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Inpatient Attending</div>
                            </>
                          ) : item.source_admitting_physician ? (
                            <>
                              <div style={{ fontWeight: 600 }}>{item.source_admitting_physician}</div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>From source record; account not linked</div>
                            </>
                          ) : '—'}
                        </td>
                      </>
                    )}

                    {activeTab === 'admitted' && (
                      <td>
                        {item.assignedNurse ? (
                          <span style={{ fontSize: '0.88rem', color: '#334155' }}>
                            {item.assignedNurse.first_name} {item.assignedNurse.last_name}
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.85rem' }}>Unassigned</span>
                        )}
                      </td>
                    )}

                    {/* Rounds Column */}
                    {activeTab === 'rounds' && (
                      <>
                        <td>
                          <div style={{ fontWeight: 600 }}>
                            {item.admission?.room?.room_number || 'Room Inpatient'}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {item.admission?.room?.room_type?.replace('_', ' ')}
                          </div>
                        </td>
                        <td>
                          {item.doctor ? (
                            <>
                              <div style={{ fontWeight: 600 }}>Dr. {item.doctor.first_name} {item.doctor.last_name}</div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{item.doctor.department || 'Inpatient'}</div>
                            </>
                          ) : '—'}
                        </td>
                        <td>
                          {item.consultation_type === 'inpatient_initial' ? (
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#fef3c7', color: '#92400e' }}>
                              Initial Assessment
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#ecfdf5', color: '#065f46' }}>
                              Ward Round
                            </span>
                          )}
                        </td>
                      </>
                    )}

                    {/* Status & Date Column */}
                    <td>
                      {activeTab === 'pending_admissions' && <span className="badge error">Requires Admission</span>}
                      {activeTab === 'admitted' && (
                        <span className={`badge ${item.status === 'pending_transfer' ? 'error' : item.discharge_requested ? 'warning' : 'success'}`}>
                          {item.status === 'pending_transfer'
                            ? `Pending Transfer${item.transfer_destination ? ` (${item.transfer_destination})` : ''}`
                            : item.discharge_requested
                              ? 'Awaiting Discharge'
                              : 'Admitted'}
                        </span>
                      )}
                      {activeTab === 'rounds' && (
                        <span className={`badge ${item.status === 'waiting' ? 'warning' : 'info'}`}>
                          {item.status.replace('_', ' ')}
                        </span>
                      )}
                      {activeTab === 'discharged' && <span className="badge info">Discharged</span>}

                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 4 }}>
                        {new Date(item.admission_date || item.scheduled_time || item.created_at).toLocaleDateString()}
                      </div>
                    </td>

                    {/* Actions Column */}
                    <td>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        {activeTab === 'pending_admissions' && (
                          <button
                            className="action-btn"
                            onClick={() => openAssignRoomForPending(item)}
                            style={{ background: '#3b82f6', color: '#fff', fontSize: '0.8rem', padding: '5px 10px' }}
                          >
                            Admit Patient
                          </button>
                        )}

                        {activeTab === 'admitted' && item.discharge_requested && (
                          <button
                            className="action-btn"
                            onClick={() => openDischargeProcess(item)}
                            style={{ background: '#f59e0b', color: '#fff', fontSize: '0.8rem', padding: '5px 10px' }}
                          >
                            <DischargeIcon size={14} /> Process Discharge
                          </button>
                        )}

                        {activeTab === 'admitted' && (
                          <>
                            <button
                              className="action-btn outline"
                              onClick={() => handlePrintAdmissionSlip(item)}
                              style={{ fontSize: '0.78rem', padding: '4px 8px' }}
                              title="Print Admission Slip"
                            >
                              <FileText size={13} /> Slip
                            </button>
                            <button
                              className="action-btn outline"
                              onClick={() => setTransferModal({ mode: 'room_transfer', admission: item })}
                              style={{ fontSize: '0.78rem', padding: '4px 8px' }}
                              title="Transfer Room / Bed"
                            >
                              <ArrowRightLeft size={13} /> Move Room
                            </button>
                            {item.status === 'pending_transfer' ? (
                              <button
                                className="action-btn"
                                onClick={() => setTransferModal({ mode: 'external_transfer_confirm', admission: item })}
                                style={{ background: '#dc2626', color: '#fff', fontSize: '0.78rem', padding: '5px 9px' }}
                                title="Confirm External Transfer Departure"
                              >
                                <Ambulance size={13} /> Go Signal / Confirm
                              </button>
                            ) : (
                              <button
                                className="action-btn outline"
                                onClick={() => setTransferModal({ mode: 'external_transfer', admission: item })}
                                style={{ fontSize: '0.78rem', padding: '4px 8px', color: '#d97706', borderColor: '#fbbf24' }}
                                title="Refer / Transfer to External Hospital (Calapan)"
                              >
                                <Ambulance size={13} /> Refer Out
                              </button>
                            )}
                          </>
                        )}

                        {activeTab === 'discharged' && (
                          <button
                            className="action-btn outline"
                            onClick={() => openDischargeProcess(item)}
                            style={{ fontSize: '0.8rem', padding: '4px 8px' }}
                          >
                            <FileText size={14} /> View Summary
                          </button>
                        )}

                        <button
                          className="action-btn outline"
                          style={{ fontSize: '0.8rem', padding: '4px 8px' }}
                          onClick={() => navigate(`/info-desk/patients/${item.patient_id || item.patient?.id}`)}
                        >
                          Record
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              currentPage={currentPage}
              totalItems={totalItems}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              itemName="records"
            />
          </div>
        )}
      </div>

      {/* ── MODAL 1: DIRECT ADMISSION - SEARCH PATIENT ── */}
      {modal === 'direct-search' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>ER Patient Intake</h3>
                <p className="modal-subtitle">Search for an existing patient or register a new patient to proceed to ER.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              {savedDraft && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: 'rgba(59, 130, 246, 0.1)',
                    border: '1px solid rgba(59, 130, 246, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ fontSize: '0.84rem' }}>
                    <div style={{ fontWeight: 700, color: '#38bdf8' }}>Unsaved Patient Form Draft</div>
                    <div style={{ opacity: 0.85, marginTop: 2 }}>
                      {savedDraft.patientForm?.first_name} {savedDraft.patientForm?.last_name}
                      {savedDraft.patientForm?.category_of_patient ? ` • ${savedDraft.patientForm.category_of_patient}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      onClick={clearPatientDraft}
                      style={{ padding: '6px 10px', minHeight: 34, fontSize: '0.78rem' }}
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      className="admin-btn-primary"
                      onClick={resumePatientDraft}
                      style={{ padding: '6px 12px', minHeight: 34, fontSize: '0.78rem' }}
                    >
                      Resume Draft
                    </button>
                  </div>
                </div>
              )}

              <div className="modal-search-input-wrap">
                <Search size={16} className="modal-search-icon" />
                <input
                  className="modal-search-input"
                  placeholder="Enter patient name..."
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="modal-search-box">
                {filteredPatients.length > 0 &&
                  filteredPatients.map((p) => (
                    <div
                      key={p.id}
                      className="modal-search-item"
                      onClick={() => selectSearchedPatientForAdmission(p)}
                    >
                      <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                        {p.first_name} {p.last_name}
                      </div>
                      <div style={{ fontSize: '0.8rem', opacity: 0.7, marginTop: 2 }}>{p.contact_number || 'No contact'}</div>
                    </div>
                  ))}
                {patientSearch.trim() && filteredPatients.length === 0 && (
                  <div className="modal-search-empty">
                    No matching patients found.
                  </div>
                )}
                {patientSearch.trim() && (
                  <div className="modal-search-create" onClick={startNewPatientAdmission}>
                    <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(59, 130, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8', flexShrink: 0 }}>
                      <Plus size={18} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, color: '#38bdf8', fontSize: '0.95rem' }}>Create new patient</div>
                      <div style={{ fontSize: '0.8rem', opacity: 0.72, marginTop: 1 }}>Register "{patientSearch.trim()}" as a new patient</div>
                    </div>
                  </div>
                )}
                {!patientSearch.trim() && filteredPatients.length === 0 && (
                  <div className="modal-search-empty">
                    Start typing a name to search...
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: DIRECT ADMISSION - PATIENT DEMOGRAPHICS FORM ── */}
      {modal === 'direct-patient-form' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Patient Admission Form</h3>
                <p className="modal-subtitle">Fill in the patient&apos;s information to proceed to ER.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>
            <form
              className="modal-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleProceedToEr();
              }}
            >
              <div className="modal-body">
                {error && <div className="modal-alert-error">{error}</div>}

                {/* Read-only Scheduled ER Attending Physician Banner */}
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: todayDoctorInfo?.primaryDoctor ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.12)',
                    border: `1px solid ${todayDoctorInfo?.primaryDoctor ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.35)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    fontSize: '0.84rem',
                  }}
                >
                  <div>
                    <span style={{ color: 'var(--admin-text-muted, #64748b)', fontWeight: 600 }}>Scheduled Attending Physician Today: </span>
                    {todayDoctorInfo?.primaryDoctor ? (
                      <strong style={{ color: '#10b981' }}>
                        {todayDoctorInfo.primaryDoctor.first_name?.startsWith('Dr.') ? '' : 'Dr. '}
                        {todayDoctorInfo.primaryDoctor.first_name} {todayDoctorInfo.primaryDoctor.last_name}
                      </strong>
                    ) : (
                      <strong style={{ color: '#f59e0b' }}>No doctor scheduled/on duty today</strong>
                    )}
                  </div>
                  {todayDoctorInfo?.primaryDoctor && (
                    <span className="badge active" style={{ fontSize: '0.72rem' }}>
                      {todayDoctorInfo.schedules?.[0]?.status === 'active' ? 'On Duty' : 'Scheduled'}
                    </span>
                  )}
                </div>

                <div className="modal-section-title">Personal Information</div>
                <div className="modal-form-row">
                  <div className="modal-form-group">
                    <label>First Name *</label>
                    <input value={patientForm.first_name} onChange={(e) => setPatientForm({ ...patientForm, first_name: e.target.value })} placeholder="e.g. Juan" required />
                  </div>
                  <div className="modal-form-group">
                    <label>Last Name *</label>
                    <input value={patientForm.last_name} onChange={(e) => setPatientForm({ ...patientForm, last_name: e.target.value })} placeholder="e.g. Dela Cruz" required />
                  </div>
                </div>

                <div className="modal-form-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                  <div className="modal-form-group">
                    <label>Date of Birth *</label>
                    <input
                      type="date"
                      max={new Date().toISOString().split('T')[0]}
                      value={patientForm.date_of_birth}
                      onChange={(e) => handleDobChange(e.target.value)}
                    />
                  </div>
                  <div className="modal-form-group">
                    <label>Age</label>
                    <input type="number" placeholder="Years" value={patientForm.age} onChange={(e) => setPatientForm({ ...patientForm, age: e.target.value })} />
                  </div>
                  <div className="modal-form-group">
                    <label>Sex *</label>
                    <select value={patientForm.gender} onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value })}>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                </div>

                <div className="modal-form-row">
                  <div className="modal-form-group">
                    <label>Category of Patient *</label>
                    <select
                      value={patientForm.category_of_patient}
                      onChange={(e) => setPatientForm({ ...patientForm, category_of_patient: e.target.value })}
                    >
                      {PATIENT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="modal-form-group">
                    <label>Contact Number</label>
                    <input value={patientForm.contact_number} onChange={(e) => setPatientForm({ ...patientForm, contact_number: e.target.value })} placeholder="e.g. 09XX-XXX-XXXX" />
                  </div>
                </div>

                <div className="modal-section-divider">
                  <div className="modal-section-title">Address &amp; Demographic Details</div>
                  <div className="modal-form-group">
                    <label>Home Address</label>
                    <input value={patientForm.address} onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })} placeholder="e.g. 123 Main St, City" />
                  </div>

                  <div className="modal-form-row">
                    <div className="modal-form-group">
                      <label>Occupation</label>
                      <input value={patientForm.occupation} onChange={(e) => setPatientForm({ ...patientForm, occupation: e.target.value })} placeholder="e.g. Engineer, Teacher" />
                    </div>
                    <div className="modal-form-group">
                      <label>Place of Birth</label>
                      <input value={patientForm.place_of_birth} onChange={(e) => setPatientForm({ ...patientForm, place_of_birth: e.target.value })} placeholder="City / Province" />
                    </div>
                  </div>

                  <div className="modal-form-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                    <div className="modal-form-group">
                      <label>Civil Status</label>
                      <select value={patientForm.civil_status} onChange={(e) => setPatientForm({ ...patientForm, civil_status: e.target.value })}>
                        <option value="single">Single</option>
                        <option value="married">Married</option>
                        <option value="divorced">Divorced</option>
                        <option value="widowed">Widowed</option>
                      </select>
                    </div>
                    <div className="modal-form-group">
                      <label>Religion</label>
                      <input value={patientForm.religion} onChange={(e) => setPatientForm({ ...patientForm, religion: e.target.value })} placeholder="e.g. Roman Catholic" />
                    </div>
                    <div className="modal-form-group">
                      <label>Nationality</label>
                      <input value={patientForm.nationality} onChange={(e) => setPatientForm({ ...patientForm, nationality: e.target.value })} placeholder="e.g. Filipino" />
                    </div>
                  </div>
                </div>

                <div className="modal-section-divider">
                  <div className="modal-section-title">Next of Kin / Emergency Contact</div>
                  <div className="modal-form-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
                    <div className="modal-form-group">
                      <label>Next of Kin Name</label>
                      <input value={patientForm.next_of_kin} onChange={(e) => setPatientForm({ ...patientForm, next_of_kin: e.target.value })} placeholder="Full name of next of kin" />
                    </div>
                    <div className="modal-form-group">
                      <label>Relationship</label>
                      <input value={patientForm.relationship} onChange={(e) => setPatientForm({ ...patientForm, relationship: e.target.value })} placeholder="e.g. Spouse, Parent" />
                    </div>
                  </div>
                  <div className="modal-form-group">
                    <label>Next of Kin Address</label>
                    <input value={patientForm.emergency_contact_address} onChange={(e) => setPatientForm({ ...patientForm, emergency_contact_address: e.target.value })} placeholder="Complete address of next of kin" />
                  </div>
                </div>
              </div>
              <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => {
                    clearPatientDraft();
                    setError('');
                  }}
                  title="Reset all typed fields"
                >
                  Clear Form
                </button>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="admin-btn-secondary" onClick={() => setModal('direct-search')}>
                    Back
                  </button>
                  <button type="submit" className="admin-btn-primary" disabled={isSubmitting}>
                    {isSubmitting ? 'Proceeding to ER...' : 'Proceed to ER'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3 & 4 SHARED ROOM / BED / CARE SECTION ── */}
      {(() => {
        const selectedRoomObj = rooms.find((r) => String(r.id) === String(admissionForm.room_id));
        const availableBeds = selectedRoomObj && !selectedRoomObj.is_flexible
          ? (selectedRoomObj.beds || []).filter((b) => !b.is_occupied)
          : [];
        const pediaAgeMismatch = selectedRoomObj?.max_age && patientForm.age !== '' && Number(patientForm.age) > Number(selectedRoomObj.max_age);
        const todayDocId = todayDoctorInfo?.primaryDoctor?.id;

        const renderRoomAndCareFields = (isDirectMode) => (
          <>
            {isDirectMode && (
              <div className="modal-form-row">
                <div className="modal-form-group">
                  <label>ER Outcome *</label>
                  <select
                    value={admissionForm.status}
                    onChange={(e) => setAdmissionForm({ ...admissionForm, status: e.target.value })}
                  >
                    <option value="admitted">Admit to Ward / Bed</option>
                    <option value="observation">Hold for ER Observation (5–6+ hrs)</option>
                    <option value="refused">Refused Admission (Waiver)</option>
                  </select>
                </div>
                <div className="modal-form-group">
                  <label>Entry Type</label>
                  <select
                    value={admissionForm.admission_entry_type}
                    onChange={(e) => setAdmissionForm({ ...admissionForm, admission_entry_type: e.target.value })}
                  >
                    <option value="er_standard">ER Standard (Guard Slip → Desk)</option>
                    <option value="direct_emergency">Direct Emergency (Info Follows)</option>
                    <option value="observation">From ER Observation</option>
                  </select>
                </div>
              </div>
            )}

            {admissionForm.status === 'refused' ? (
              <div className="modal-form-group">
                <label>Refusal Reason / Waiver Notes *</label>
                <textarea
                  value={admissionForm.refusal_reason}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, refusal_reason: e.target.value })}
                  placeholder="Document patient/relative refusal details and signed waiver..."
                  required
                />
              </div>
            ) : admissionForm.status === 'admitted' && (
              <>
                <div className="modal-form-row">
                  <div className="modal-form-group">
                    <label>Room / Ward *</label>
                    <select
                      value={admissionForm.room_id}
                      onChange={(e) => handleRoomSelectChange(e.target.value)}
                      required
                    >
                      <option value="">Select an available room</option>
                      {rooms.map((r) => {
                        const totalB = (r.beds || []).length;
                        const freeB = (r.beds || []).filter((b) => !b.is_occupied).length;
                        return (
                          <option key={r.id} value={r.id}>
                            {r.room_number} — {r.is_flexible ? 'Flexible Multi-Occupancy' : `${freeB}/${totalB} free`}
                            {r.max_age ? ` (≤${r.max_age} yrs)` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {selectedRoomObj?.is_flexible ? (
                    <div className="modal-form-group">
                      <label>Bed Assignment</label>
                      <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', color: '#059669', fontSize: '0.82rem', fontWeight: 600 }}>
                        Flexible Kubo-Style Ward (no fixed bed required)
                      </div>
                    </div>
                  ) : (
                    <div className="modal-form-group">
                      <label>Specific Bed *</label>
                      <select
                        value={admissionForm.bed_id}
                        onChange={(e) => setAdmissionForm({ ...admissionForm, bed_id: e.target.value })}
                        required={availableBeds.length > 0}
                      >
                        <option value="">Select available bed</option>
                        {availableBeds.map((b) => (
                          <option key={b.id} value={b.id}>{b.bed_number}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {pediaAgeMismatch && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, background: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(245, 158, 11, 0.35)', color: '#d97706', fontSize: '0.8rem', fontWeight: 600, marginBottom: 12 }}>
                    <AlertTriangle size={15} /> Notice: {selectedRoomObj.room_number} is designated for ages {selectedRoomObj.max_age} and below (patient is {patientForm.age} yrs).
                  </div>
                )}
              </>
            )}

            <div className="modal-form-group">
              <label>Attending Physician (Scheduled for Today)</label>
              {(() => {
                const docObj = selectedConsultation?.doctor
                  || inpatientDoctors.find((d) => String(d.id) === String(admissionForm.attending_doctor_id))
                  || todayDoctorInfo?.primaryDoctor;
                return (
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: '1px solid var(--admin-card-border, rgba(148, 163, 184, 0.3))',
                      background: 'var(--search-box-bg, rgba(148, 163, 184, 0.08))',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.88rem',
                    }}
                  >
                    <strong>
                      {docObj
                        ? `${docObj.first_name?.startsWith('Dr.') ? '' : 'Dr. '}${docObj.first_name} ${docObj.last_name}`
                        : 'No scheduled doctor assigned'}
                    </strong>
                    {docObj && <span className="badge active" style={{ fontSize: '0.72rem' }}>Auto-assigned (Duty Roster)</span>}
                  </div>
                );
              })()}
            </div>

            {!isDirectMode && (
              <div className="modal-form-group">
                <label>Category of Patient</label>
                <select
                  value={patientForm.category_of_patient}
                  onChange={(e) => setPatientForm({ ...patientForm, category_of_patient: e.target.value })}
                >
                  {PATIENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 8, background: 'var(--search-box-bg, rgba(148, 163, 184, 0.08))', marginBottom: 14, fontSize: '0.84rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={admissionForm.oxygen_required}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, oxygen_required: e.target.checked })}
                />
                Oxygen Required (Prep at Bed)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={admissionForm.consent_signed}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, consent_signed: e.target.checked })}
                />
                Consent to Care Signed
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={admissionForm.philhealth_nbb}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, philhealth_nbb: e.target.checked })}
                />
                PhilHealth NBB
              </label>
            </div>

            {/* Admission Slip Details: Side Drip, Contraptions & Special Endorsement */}
            <div style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid var(--admin-card-border, rgba(148,163,184,0.28))', background: 'var(--search-box-bg, rgba(148, 163, 184, 0.06))', marginBottom: 14 }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#38bdf8', marginBottom: 10 }}>
                Ward Admission Slip (Contraptions, Side Drip &amp; Special Endorsement)
              </div>
              <div className="modal-form-group" style={{ marginBottom: 10 }}>
                <label>Side Drip</label>
                <input
                  value={admissionForm.side_drip}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, side_drip: e.target.value })}
                  placeholder="e.g. D5W + MgSO4 / None"
                />
              </div>
              <div className="modal-form-group" style={{ marginBottom: 10 }}>
                <label>Contraptions Attached</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: '0.82rem', marginTop: 4 }}>
                  {CONTRAPTION_OPTIONS.map((opt) => {
                    const checkedItems = admissionForm.contraptions?.items || [];
                    const isChecked = checkedItems.includes(opt.key);
                    return (
                      <label key={opt.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', marginBottom: 0 }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            let nextItems;
                            if (opt.key === 'None') {
                              nextItems = e.target.checked ? ['None'] : [];
                            } else {
                              const cleaned = checkedItems.filter((k) => k !== 'None');
                              nextItems = e.target.checked
                                ? [...cleaned, opt.key]
                                : cleaned.filter((k) => k !== opt.key);
                            }
                            setAdmissionForm({
                              ...admissionForm,
                              oxygen_required: nextItems.includes('O2') ? true : admissionForm.oxygen_required,
                              contraptions: { ...admissionForm.contraptions, items: nextItems },
                            });
                          }}
                        />
                        {opt.key === 'O2' ? 'O2' : opt.label}
                      </label>
                    );
                  })}
                </div>
                {(admissionForm.contraptions?.items || []).includes('O2') && (
                  <input
                    style={{ marginTop: 8 }}
                    value={admissionForm.contraptions?.o2_lpm || ''}
                    onChange={(e) => setAdmissionForm({
                      ...admissionForm,
                      contraptions: { ...admissionForm.contraptions, o2_lpm: e.target.value },
                    })}
                    placeholder="O2 flow rate (LPM), e.g. 2 LPM"
                  />
                )}
                {(admissionForm.contraptions?.items || []).includes('Others') && (
                  <input
                    style={{ marginTop: 8 }}
                    value={admissionForm.contraptions?.others || ''}
                    onChange={(e) => setAdmissionForm({
                      ...admissionForm,
                      contraptions: { ...admissionForm.contraptions, others: e.target.value },
                    })}
                    placeholder="Specify other contraption..."
                  />
                )}
              </div>
              <div className="modal-form-group" style={{ marginBottom: 0 }}>
                <label>Special Endorsement</label>
                <textarea
                  rows={2}
                  value={admissionForm.special_endorsement}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, special_endorsement: e.target.value })}
                  placeholder="Special precautions, isolation, fall risk, allergies, or ward endorsement notes..."
                />
              </div>
            </div>
          </>
        );

        return (
          <>
            {modal === 'direct-assign-room' && (
              <div className="modal-overlay" onClick={() => setModal(null)}>
                <div className="modal pmed-form-modal" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div>
                      <h3>Direct Admission</h3>
                      <p className="modal-subtitle">Assign room, bed, attending physician, and admission requirements.</p>
                    </div>
                    <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal">
                      <X size={20} />
                    </button>
                  </div>
                  <form className="modal-form" onSubmit={handleSubmitDirectAdmission}>
                    <div className="modal-body">
                      <div className="modal-patient-banner">
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>
                            {patientForm.first_name} {patientForm.last_name}
                          </div>
                          <div style={{ fontSize: '0.82rem', opacity: 0.78 }}>
                            {patientForm.age} yrs ({patientForm.gender}) &bull; Category: <span style={{ fontWeight: 700, color: '#38bdf8' }}>{patientForm.category_of_patient}</span>
                          </div>
                        </div>
                      </div>
                      {error && <div className="modal-alert-error">{error}</div>}
                      {renderRoomAndCareFields(true)}
                    </div>
                    <div className="modal-footer">
                      <button type="button" className="admin-btn-secondary" onClick={() => setModal('direct-patient-form')}>
                        Back
                      </button>
                      <button type="submit" className="admin-btn-primary" disabled={isSubmitting}>
                        {isSubmitting ? 'Saving...' : admissionForm.status === 'observation' ? 'Place Under Observation' : admissionForm.status === 'refused' ? 'Record Refusal' : 'Admit Patient'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {modal === 'pending-assign-room' && selectedConsultation && (
              <div className="modal-overlay" onClick={() => setModal(null)}>
                <div className="modal pmed-form-modal" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div>
                      <h3>Admit Patient</h3>
                      <p className="modal-subtitle">Doctor requested admission. Assign a room, bed, and admission requirements.</p>
                    </div>
                    <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal">
                      <X size={20} />
                    </button>
                  </div>
                  <form className="modal-form" onSubmit={handleSubmitPendingAdmission}>
                    <div className="modal-body">
                      <div className="modal-patient-banner">
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>
                            {selectedConsultation.patient?.first_name} {selectedConsultation.patient?.last_name}
                          </div>
                          <div style={{ fontSize: '0.82rem', opacity: 0.72 }}>
                            Consultation ID: #{selectedConsultation.id} &bull; Referred by: Dr. {selectedConsultation.doctor?.first_name} {selectedConsultation.doctor?.last_name}
                          </div>
                        </div>
                      </div>
                      {error && <div className="modal-alert-error">{error}</div>}
                      {renderRoomAndCareFields(false)}
                    </div>
                    <div className="modal-footer">
                      <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>
                        Cancel
                      </button>
                      <button type="submit" className="admin-btn-primary" disabled={isSubmitting}>
                        {isSubmitting ? 'Admitting...' : 'Admit Patient'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </>
        );
      })()}

      {/* ── MODAL 5: DISCHARGE PROCESS MODAL (Discharge Slip + Clinical Face Sheet + Home Meds) ── */}
      {modal === 'discharge-process' && dischargeData && (() => {
        const adm = dischargeData.admission;
        const isAlreadyDone = adm.status === 'discharged' || adm.status === 'transferred';
        return (
          <div className="modal-overlay" onClick={() => setModal(null)}>
            <div className="modal pmed-form-modal" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h3>{isAlreadyDone ? 'Discharge Package & Forms' : 'Process Discharge, Clearance Slip & Face Sheet'}</h3>
                  <p className="modal-subtitle">
                    Patient: <strong>{adm.patient?.first_name} {adm.patient?.last_name}</strong> • Room: <strong>{adm.room?.room_number || 'Unassigned'}</strong> • Stay: <strong>{computeDaysInHospital(adm.admission_date, adm.discharge_date, adm.source_total_days)}</strong>
                  </p>
                </div>
                <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal">
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* 1. DISCHARGE SLIP CLEARANCE */}
                <div className="modal-subcard">
                  <h4 style={{ margin: '0 0 10px 0', fontSize: '0.92rem', color: '#38bdf8' }}>
                    1. Discharge Slip — Department Clearance &amp; Equipment Checklist
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: 6, opacity: 0.75 }}>OUT Clearance</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.84rem' }}>
                        {OUT_CLEARANCE_DEPARTMENTS.map((dept) => (
                          <label key={dept.key} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={Boolean(dischargeForm.out_clearance[dept.key])}
                              onChange={(e) => setDischargeForm({
                                ...dischargeForm,
                                out_clearance: { ...dischargeForm.out_clearance, [dept.key]: e.target.checked },
                              })}
                            />
                            {dept.label}
                          </label>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: 6, opacity: 0.75 }}>IN / Returned Equipment Checklist</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.84rem' }}>
                        {IN_EQUIPMENT_ITEMS.map((eq) => (
                          <label key={eq.key} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={Boolean(dischargeForm.in_equipment[eq.key])}
                              onChange={(e) => setDischargeForm({
                                ...dischargeForm,
                                in_equipment: { ...dischargeForm.in_equipment, [eq.key]: e.target.checked },
                              })}
                            />
                            {eq.label}
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="modal-form-row">
                    <div className="modal-form-group" style={{ marginBottom: 0 }}>
                      <label>PhilHealth Status</label>
                      <input
                        value={dischargeForm.philhealth_status}
                        onChange={(e) => setDischargeForm({ ...dischargeForm, philhealth_status: e.target.value })}
                        placeholder="e.g. PhilHealth NBB / Member"
                      />
                    </div>
                    <div className="modal-form-group" style={{ marginBottom: 0 }}>
                      <label>Checked By</label>
                      <input
                        value={dischargeForm.checked_by}
                        onChange={(e) => setDischargeForm({ ...dischargeForm, checked_by: e.target.value })}
                        placeholder="Clearing staff name"
                      />
                    </div>
                  </div>
                  <div className="modal-form-group" style={{ marginTop: 10, marginBottom: 0 }}>
                    <label>Clearance Remarks</label>
                    <input
                      value={dischargeForm.remarks}
                      onChange={(e) => setDischargeForm({ ...dischargeForm, remarks: e.target.value })}
                      placeholder="Clearance notes, missing items, or billing remarks..."
                    />
                  </div>
                </div>

                {/* 2. CLINICAL FACE SHEET OUTCOMES */}
                <div className="modal-subcard">
                  <h4 style={{ margin: '0 0 10px 0', fontSize: '0.92rem', color: '#38bdf8' }}>
                    2. Clinical Face Sheet — Outcome &amp; Disposition
                  </h4>
                  <div className="modal-form-row" style={{ alignItems: 'start' }}>
                    <div className="modal-form-group">
                      <label>Final Diagnosis</label>
                      <input
                        value={dischargeForm.final_diagnosis}
                        onChange={(e) => setDischargeForm((prev) => ({ ...prev, final_diagnosis: e.target.value }))}
                        placeholder="Final clinical diagnosis"
                      />
                    </div>
                    <IcdCodeAutoField
                      diagnosis={dischargeForm.final_diagnosis}
                      procedure={dischargeForm.surgical_procedure}
                      value={dischargeForm.icd_code}
                      onChange={(code) => setDischargeForm((prev) => ({ ...prev, icd_code: code }))}
                      resetKey={`${dischargeData?.admission?.id}-${modal}`}
                    />
                  </div>
                  <div className="modal-form-row">
                    <div className="modal-form-group">
                      <label>Condition on Discharge</label>
                      <select
                        value={dischargeForm.condition_at_discharge}
                        onChange={(e) => setDischargeForm({ ...dischargeForm, condition_at_discharge: e.target.value })}
                      >
                        {CONDITION_ON_DISCHARGE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                    <div className="modal-form-group">
                      <label>Disposition</label>
                      <select
                        value={dischargeForm.discharge_disposition}
                        onChange={(e) => setDischargeForm({ ...dischargeForm, discharge_disposition: e.target.value })}
                      >
                        {DISCHARGE_DISPOSITION_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="modal-form-row">
                    <div className="modal-form-group" style={{ marginBottom: 0 }}>
                      <label>Complication</label>
                      <input
                        value={dischargeForm.complication}
                        onChange={(e) => setDischargeForm({ ...dischargeForm, complication: e.target.value })}
                        placeholder="None / specify if any"
                      />
                    </div>
                    <div className="modal-form-group" style={{ marginBottom: 0 }}>
                      <label>Follow-Up Date</label>
                      <input
                        type="date"
                        value={dischargeForm.follow_up_date}
                        onChange={(e) => setDischargeForm({ ...dischargeForm, follow_up_date: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="modal-form-group" style={{ marginTop: 10, marginBottom: 0 }}>
                    <label>Surgical Procedure / Pathological Reports</label>
                    <input
                      value={dischargeForm.surgical_procedure}
                      onChange={(e) => setDischargeForm({ ...dischargeForm, surgical_procedure: e.target.value })}
                      placeholder="None / specify procedures or reports"
                    />
                  </div>
                </div>

                {/* 3. HOME MEDICATIONS PREVIEW */}
                <div className="modal-subcard">
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '0.92rem' }}>3. Home Medication Sheet ({dischargeData.prescription?.items?.length || 0} item(s))</h4>
                  {dischargeData.prescription && dischargeData.prescription.items && dischargeData.prescription.items.length > 0 ? (
                    <ul style={{ margin: 0, paddingLeft: 20, opacity: 0.9, fontSize: '0.85rem' }}>
                      {dischargeData.prescription.items.map((item) => (
                        <li key={item.id} style={{ marginBottom: 4 }}>
                          <strong>{item.medication_name}</strong> — {item.dosage} ({item.frequency}x {item.frequency_unit}) {item.instructions ? `• ${item.instructions}` : ''}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p style={{ margin: 0, opacity: 0.65, fontSize: '0.86rem' }}>No take-home medications prescribed.</p>
                  )}
                </div>

                {!isAlreadyDone && (
                  <p style={{ margin: 0, opacity: 0.78, fontSize: '0.86rem', lineHeight: '1.45' }}>
                    Confirming will finalize discharge, release <strong>{adm.room?.room_number}</strong>, save the Discharge Slip &amp; Clinical Face Sheet, and print the Home Medication Sheet + Discharge QR, Discharge Slip, and Clinical Face Sheet.
                  </p>
                )}
              </div>

              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button type="button" className="admin-btn-primary" onClick={confirmAndPrintDischarge} disabled={isSubmitting}>
                  <FileText size={16} /> {isAlreadyDone ? 'Save & Print Discharge Forms' : 'Confirm & Print Discharge Package'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* ── MODAL 6: ROOM & EXTERNAL TRANSFER MODALS ── */}
      <TransferModals
        mode={transferModal.mode}
        admission={transferModal.admission}
        onClose={() => setTransferModal({ mode: null, admission: null })}
        onCompleted={(msg) => {
          setSuccess(msg);
          fetchData();
          fetchDropdowns();
          setTimeout(() => setSuccess(''), 3500);
        }}
      />
    </>
  );
}
