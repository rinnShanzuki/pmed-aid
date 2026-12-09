import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useRealtimeSync } from '../../contexts/RealtimeSyncContext';
import { Stethoscope, Search, Plus, Save, CheckCircle, LogOut, AlertCircle, Pill, ArrowLeft, ArrowRight, Trash2, User, Clock, FileText, BedDouble, Send, Activity, Ambulance, ArrowRightLeft, ClipboardList, ChevronDown, ChevronUp } from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import TransferModals from '../../components/common/TransferModals';
import IcdCodeAutoField from '../../components/common/IcdCodeAutoField';
import { validateMedicationItem, validateVitalSigns } from '../../utils/validation';
import { parseMedicationDosage, ALL_DOSAGE_UNITS } from '../../utils/medicationParser';
import HistoryPhysicalExamForm, { createEmptyHistoryPhysicalExam } from '../../components/doctor/HistoryPhysicalExamForm';
import ReviewOfSystemForm, { createEmptyReviewOfSystem } from '../../components/doctor/ReviewOfSystemForm';
import ProgressNotesOrdersForm, { createEmptyDoctorOrders } from '../../components/doctor/ProgressNotesOrdersForm';
import { CONDITION_ON_DISCHARGE_OPTIONS, DISCHARGE_DISPOSITION_OPTIONS } from '../../utils/hospitalFormPrints';

export default function Consultations() {
  const { on, off } = useRealtimeSync();
  const [consultations, setConsultations] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;

  const [modal, setModal] = useState(null); // 'consultation' or 'admission_session'
  const [selectedRecord, setSelectedRecord] = useState(null);

  const [notes, setNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [admittingDiagnosis, setAdmittingDiagnosis] = useState('');
  const [nextConsultationDate, setNextConsultationDate] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [vitals, setVitals] = useState({ bp: '', rr: '', wt: '', pr: '', hr: '', temp: '', ht: '', o2_sat: '' });
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [progressNotes, setProgressNotes] = useState('');
  const [hpForm, setHpForm] = useState(() => createEmptyHistoryPhysicalExam());
  const [rosForm, setRosForm] = useState(() => createEmptyReviewOfSystem());
  const [ordersForm, setOrdersForm] = useState(() => createEmptyDoctorOrders());
  const [activeAdmissionTab, setActiveAdmissionTab] = useState('hp');
  const [showAdmissionRef, setShowAdmissionRef] = useState(false);
  const [sessionStatus, setSessionStatus] = useState('not_started');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  // Prescription form states
  const [prescriptionItems, setPrescriptionItems] = useState([]);
  const [newMedication, setNewMedication] = useState({ medication_name: '', dosage: '', dosage_unit: 'mg', frequency: 1, frequency_unit: 'daily', duration: '', route: 'oral', instructions: '', start_time: '', interval_hours: '24' });
  const [medications, setMedications] = useState([]);
  const [availableDosageUnits, setAvailableDosageUnits] = useState(ALL_DOSAGE_UNITS);
  const [parsedUnitValues, setParsedUnitValues] = useState({});
  const [showPrescriptionForm, setShowPrescriptionForm] = useState(false);

  // Admission confirmation & transfer flow states
  const [showAdmissionConfirm, setShowAdmissionConfirm] = useState(false);
  const [submittingAdmission, setSubmittingAdmission] = useState(false);
  const [transferModal, setTransferModal] = useState({ mode: null, admission: null });
  const [showDischargeModal, setShowDischargeModal] = useState(false);
  const [submittingDischarge, setSubmittingDischarge] = useState(false);
  const [dischargeForm, setDischargeForm] = useState({
    final_diagnosis: '',
    condition_at_discharge: 'Improved',
    discharge_disposition: 'Discharged',
    complication: '',
    surgical_procedure: '',
    icd_code: '',
    follow_up_date: '',
    discharge_summary: '',
    follow_up_instructions: 'Follow prescribed take-home medications.',
  });

  useEffect(() => {
    fetchData();
    fetchMedications();

    // Set up real-time listeners
    on('consultation:created', () => {
      fetchData();
      setSuccess('New consultation received!');
      setTimeout(() => setSuccess(''), 3000);
    });

    on('consultation:updated', () => {
      fetchData();
      setSuccess('Consultation updated!');
      setTimeout(() => setSuccess(''), 3000);
    });

    on('consultation:admission_requested', () => {
      fetchData();
      setSuccess('Admission requested!');
      setTimeout(() => setSuccess(''), 3000);
    });

    return () => {
      off('consultation:created');
      off('consultation:updated');
      off('consultation:admission_requested');
    };
  }, [on, off]);

  async function fetchMedications() {
    try {
      const { data } = await api.get('/medications');
      setMedications(data.data || []);
    } catch (err) { console.error(err); }
  }

  async function fetchData() {
    setLoading(true);
    try {
      const queueRes = await api.get('/consultations', {
        params: { status: 'waiting,in_session', due_only: 'true' }
      });
      const queueList = queueRes.data?.data || [];
      setConsultations(queueList);
    } catch (err) {
      console.error(err);
      setError('Failed to load records.');
    } finally {
      setLoading(false);
    }
  }

  async function openConsultationSession(consultation) {
    setSelectedRecord(consultation);
    setNotes(consultation.doctor_notes || '');
    setDiagnosis(consultation.diagnosis || consultation.admitting_diagnosis || '');
    setAdmittingDiagnosis(
      consultation.admitting_diagnosis ||
      consultation.admission?.diagnosis ||
      consultation.diagnosis ||
      ''
    );
    setTreatmentPlan(consultation.treatment_plan || consultation.admission?.treatment_plan || '');
    setProgressNotes(consultation.progress_notes || consultation.admission?.progress_notes || '');
    setHpForm(createEmptyHistoryPhysicalExam(consultation.history_physical_exam));
    setRosForm(createEmptyReviewOfSystem(consultation.review_of_system));
    setOrdersForm(createEmptyDoctorOrders(consultation.doctor_orders));
    setActiveAdmissionTab('hp');
    setShowAdmissionRef(false);
    setNextConsultationDate(consultation.next_consultation_date ? new Date(consultation.next_consultation_date).toISOString().split('T')[0] : '');
    setChiefComplaint(consultation.chief_complaint || '');
    const v = consultation.vital_signs || consultation.admission_last_vitals || consultation.prior_opd_consultation?.vital_signs || {};
    setVitals({
      bp: v.bp || '',
      rr: v.rr || '',
      wt: v.wt || '',
      pr: v.pr || v.hr || '',
      hr: v.hr || v.pr || '',
      temp: v.temp || '',
      ht: v.ht || '',
      o2_sat: v.o2_sat || ''
    });
    setPrescriptionItems([]);
    setNewMedication({ medication_name: '', dosage: '', dosage_unit: 'mg', frequency: 1, frequency_unit: 'daily', duration: '', route: 'oral', instructions: '', start_time: '', interval_hours: '24' });
    setAvailableDosageUnits(ALL_DOSAGE_UNITS);
    setParsedUnitValues({});
    setError(''); setSuccess(''); setShowPrescriptionForm(false);
    setShowAdmissionConfirm(false);
    setModal('consultation');

    if (consultation.status === 'waiting' || consultation.status === 'not_started' || !consultation.status) {
      setSessionStatus('in_session');
      try {
        await api.put(`/consultations/${consultation.id}`, { status: 'in_session' });
        fetchData();
      } catch (err) {
        console.error("Failed to start session", err);
      }
    } else {
      setSessionStatus(consultation.status);
    }
  }

  function handleMedicationNameChange(rawName) {
    const trimmed = rawName.trim();
    const matchedMed = medications.find(
      (m) => m.name.trim().toLowerCase() === trimmed.toLowerCase()
    );

    if (matchedMed) {
      const parsed = parseMedicationDosage(matchedMed.name, medications);
      setAvailableDosageUnits(parsed.units);
      setParsedUnitValues(parsed.valuesByUnit);
      setNewMedication((prev) => ({
        ...prev,
        medication_name: matchedMed.name,
        dosage: parsed.defaultDosage || '',
        dosage_unit: parsed.defaultUnit || 'mg',
      }));
      return;
    }

    setAvailableDosageUnits(ALL_DOSAGE_UNITS);
    setParsedUnitValues({});
    setNewMedication((prev) => ({
      ...prev,
      medication_name: rawName,
      ...(trimmed === '' ? { dosage: '', dosage_unit: 'mg' } : {}),
    }));
  }

  function handleDosageUnitChange(nextUnit) {
    setNewMedication((prev) => ({
      ...prev,
      dosage_unit: nextUnit,
      ...(parsedUnitValues[nextUnit] ? { dosage: parsedUnitValues[nextUnit] } : {}),
    }));
  }

  function handleMedicationChange(field, value) {
    let updates = { [field]: value };
    if (field === 'frequency' || field === 'frequency_unit') {
      const freq = field === 'frequency' ? parseFloat(value) : parseFloat(newMedication.frequency);
      const unit = field === 'frequency_unit' ? value : newMedication.frequency_unit;
      if (unit === 'hourly') updates.interval_hours = '';
      else if (unit === 'daily' && freq > 0) updates.interval_hours = (24 / freq).toString();
      else updates.interval_hours = '';
    }
    setNewMedication({ ...newMedication, ...updates });
  }

  async function startSession() {
    setError('');
    try {
      await api.put(`/consultations/${selectedRecord.id}`, { status: 'in_session' });
      setSessionStatus('in_session');
      setSuccess('Session started.');
      setTimeout(() => setSuccess(''), 2000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to start session.');
    }
  }

  function formatPrescriptionDraft(draft) {
    const isInitialErAdmission = !selectedRecord?.admission_id;
    const normalizedDraft = isInitialErAdmission
      ? {
          ...draft,
          frequency: 1,
          frequency_unit: 'daily',
          duration: '1 Day',
          interval_hours: '',
        }
      : draft;
    const medErr = validateMedicationItem(normalizedDraft, { requireDuration: !isInitialErAdmission });
    if (medErr) return { error: medErr };
    const val = normalizedDraft.dosage.trim();
    const unit = normalizedDraft.dosage_unit;
    const formattedDosage = (unit && unit !== 'custom' && !new RegExp(`\\b${unit}\\b`, 'i').test(val))
      ? `${val} ${unit}`
      : val;
    return {
      item: {
        ...normalizedDraft,
        medication_name: normalizedDraft.medication_name.trim(),
        dosage: formattedDosage,
        is_er_24hr: isInitialErAdmission,
        id: Date.now()
      }
    };
  }

  function addPrescriptionItem() {
    const { item, error: draftErr } = formatPrescriptionDraft(newMedication);
    if (draftErr) {
      setError(draftErr);
      return;
    }
    setPrescriptionItems([...prescriptionItems, item]);
    setNewMedication({ medication_name: '', dosage: '', dosage_unit: 'mg', frequency: 1, frequency_unit: 'daily', duration: '', route: 'oral', instructions: '', start_time: '', interval_hours: '24' });
    setAvailableDosageUnits(ALL_DOSAGE_UNITS);
    setParsedUnitValues({});
    setError('');
  }

  function resolveItemsBeforeSubmit() {
    const items = [...prescriptionItems];
    if (showPrescriptionForm) {
      const hasDraft = Boolean(
        newMedication.medication_name.trim() ||
        newMedication.dosage.trim() ||
        newMedication.duration.trim()
      );
      if (hasDraft) {
        const { item, error: draftErr } = formatPrescriptionDraft(newMedication);
        if (draftErr) {
          setError(draftErr);
          return null;
        }
        items.push(item);
      }
      if (items.length === 0) {
        setError('Please add at least one medication to the prescription list before saving.');
        return null;
      }
    }
    return items;
  }

  function removePrescriptionItem(id) {
    setPrescriptionItems(prescriptionItems.filter(item => item.id !== id));
  }

  // --- CONSULTATION FLOW ACTIONS ---
  function handleRequestAdmissionClick() {
    if (!diagnosis.trim()) {
      setError('Please enter Primary Diagnosis before requesting admission.');
      return;
    }
    const vitalsErr = validateVitalSigns(vitals);
    if (vitalsErr) {
      setError(vitalsErr);
      return;
    }
    setError('');
    setShowAdmissionConfirm(true);
  }

  async function requestAdmissionConsultation() {
    if (!diagnosis.trim()) { setError('Please enter diagnosis.'); return; }
    const vitalsErr = validateVitalSigns(vitals);
    if (vitalsErr) { setError(vitalsErr); return; }
    const itemsToSave = (showPrescriptionForm || prescriptionItems.length > 0) ? resolveItemsBeforeSubmit() : [];
    if (itemsToSave === null) return;
    setError('');
    setSubmittingAdmission(true);
    try {
      if (itemsToSave.length > 0) {
        await api.post('/prescriptions', {
          consultation_id: selectedRecord.id,
          patient_id: selectedRecord.patient_id,
          type: 'in_hospital',
          notes: notes || 'Initial 24-hour ER/admission prescription',
          items: itemsToSave.map(({ id, ...item }) => item)
        });
      }
      await api.post(`/consultations/${selectedRecord.id}/request-admission`, {
        diagnosis: diagnosis.trim(),
        doctor_notes: notes || '',
        chief_complaint: chiefComplaint,
        vital_signs: vitals,
        handover: false
      });
      setShowAdmissionConfirm(false);
      setSuccess(
        itemsToSave.length > 0
          ? 'Initial 24-hour prescription saved & admission request forwarded to Information Desk.'
          : 'Admission requested successfully and forwarded to Information Desk.'
      );
      setModal(null); setTimeout(() => { setSuccess(''); fetchData(); }, 2000);
    } catch (err) {
      setShowAdmissionConfirm(false);
      setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to request admission.');
    } finally {
      setSubmittingAdmission(false);
    }
  }

  async function completeInpatientConsultation(handover = false, skipPrescription = false) {
    const isDirectInitial = Boolean(selectedRecord.admission_id && selectedRecord.consultation_type === 'inpatient_initial');
    const diagToCheck = isDirectInitial ? (admittingDiagnosis || diagnosis) : admittingDiagnosis;
    if (!diagToCheck || !diagToCheck.trim()) {
      setError(isDirectInitial ? 'Please enter the initial / admitting diagnosis.' : 'Please enter the admitting diagnosis.');
      return;
    }
    const vitalsErr = validateVitalSigns(vitals);
    if (vitalsErr) { setError(vitalsErr); return; }
    const itemsToSave = (handover || skipPrescription) ? [] : resolveItemsBeforeSubmit();
    if (!handover && !skipPrescription && itemsToSave === null) return;
    setError('');
    try {
      if (itemsToSave.length > 0 && !handover && !skipPrescription) {
        await api.post('/prescriptions', {
          consultation_id: selectedRecord.id,
          admission_id: selectedRecord.admission_id,
          patient_id: selectedRecord.patient_id,
          type: 'in_hospital',
          notes: notes || treatmentPlan || 'In-hospital medication orders',
          items: itemsToSave.map(({ id, ...item }) => item)
        });
      }
      await api.post(`/consultations/${selectedRecord.id}/complete-inpatient`, {
        admitting_diagnosis: (admittingDiagnosis || diagnosis).trim(),
        diagnosis: (diagnosis || admittingDiagnosis).trim(),
        treatment_plan: treatmentPlan,
        progress_notes: progressNotes,
        doctor_notes: notes || '',
        chief_complaint: chiefComplaint,
        vital_signs: vitals,
        history_physical_exam: hpForm,
        review_of_system: rosForm,
        doctor_orders: ordersForm,
        next_consultation_date: nextConsultationDate || null,
        handover
      });
      setSuccess('Inpatient consultation completed successfully' + (nextConsultationDate ? ` (Next round scheduled: ${nextConsultationDate})` : '') + '!');
      setModal(null); setTimeout(() => { setSuccess(''); fetchData(); }, 2000);
    } catch (err) { setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to complete inpatient consultation.'); }
  }

  function openDischargeModalFromSession() {
    if (!selectedRecord?.admission_id) {
      setError('Patient is not currently admitted.');
      return;
    }
    const dischargeItems = showPrescriptionForm ? resolveItemsBeforeSubmit() : prescriptionItems;
    if (showPrescriptionForm && dischargeItems === null) return;
    setError('');
    setDischargeForm({
      final_diagnosis: admittingDiagnosis || diagnosis || selectedRecord.admission?.diagnosis || '',
      condition_at_discharge: selectedRecord.admission?.condition_at_discharge || 'Improved',
      discharge_disposition: selectedRecord.admission?.discharge_disposition || 'Discharged',
      complication: selectedRecord.admission?.complication || '',
      surgical_procedure: selectedRecord.admission?.surgical_procedure || '',
      icd_code: selectedRecord.admission?.icd_code || selectedRecord.admission?.source_icd_rvu_code || '',
      follow_up_date: nextConsultationDate || '',
      discharge_summary: progressNotes || notes || treatmentPlan || 'Patient stable for discharge.',
      follow_up_instructions: notes || 'Follow prescribed take-home medications.',
    });
    setShowDischargeModal(true);
  }

  async function submitDischargeFromSession(e) {
    e.preventDefault();
    if (!selectedRecord?.admission_id) return;
    if (!dischargeForm.final_diagnosis.trim()) {
      setError('Please enter Final Diagnosis for the Clinical Face Sheet.');
      return;
    }
    const dischargeItems = showPrescriptionForm ? resolveItemsBeforeSubmit() : prescriptionItems;
    if (showPrescriptionForm && dischargeItems === null) return;
    setError('');
    setSubmittingDischarge(true);
    try {
      if (dischargeItems.length > 0) {
        await api.post('/prescriptions', {
          consultation_id: selectedRecord.id,
          admission_id: selectedRecord.admission_id,
          patient_id: selectedRecord.patient_id,
          type: 'discharge',
          notes: dischargeForm.follow_up_instructions || notes || 'Take-home discharge medications',
          items: dischargeItems.map(({ id, ...item }) => item),
        });
      }
      await api.post(`/admissions/${selectedRecord.admission_id}/request-discharge`, {
        ...dischargeForm,
        follow_up_date: dischargeForm.follow_up_date || null,
        notes: dischargeForm.follow_up_instructions || notes,
      });
      await completeInpatientConsultation(false, true);
      setShowDischargeModal(false);
      setSuccess('Discharge & Clinical Face Sheet outcomes submitted to Info Desk!');
      setModal(null);
      setTimeout(() => { setSuccess(''); fetchData(); }, 2000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to request discharge.');
    } finally {
      setSubmittingDischarge(false);
    }
  }

  const listToFilter = consultations;
  const filtered = listToFilter.filter(item => {
    if (!search) return true;
    const name = `${item.patient?.first_name} ${item.patient?.last_name}`.toLowerCase();
    return name.includes(search.toLowerCase());
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  const paginatedConsultations = filtered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  function renderPrescriptionForm() {
    const isInitialErAdmission = !selectedRecord?.admission_id;
    return (
      <div style={{ marginTop: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 16px 0', borderBottom: '1px solid var(--admin-card-border, #e2e8f0)', paddingBottom: 8 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--admin-text, #1e293b)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Pill size={18} /> {isInitialErAdmission ? 'Initial 24-Hour ER / Admission Prescription' : 'Electronic Prescription'}
            </h3>
            {isInitialErAdmission && (
              <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--admin-text-muted, #64748b)' }}>
                Prescribe initial 24-hour medications for Pharmacy dispensing / ER initial doses prior to Ward transfer.
              </p>
            )}
          </div>
          <button onClick={() => setShowPrescriptionForm(false)} style={{ background: 'none', border: 'none', color: 'var(--admin-text-muted, #64748b)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
            Close Form
          </button>
        </div>

        <div style={{ background: 'var(--search-box-bg, #f8fafc)', padding: 24, borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16, marginBottom: 20 }}>
            <div style={{ gridColumn: 'span 2' }}><label style={lbl}>Medication *</label>
              <input style={inp} value={newMedication.medication_name} onChange={e => handleMedicationNameChange(e.target.value)} list="med-list-doc" placeholder="e.g. Paracetamol" />
              <datalist id="med-list-doc">{medications.map(m => <option key={m.id} value={m.name} />)}</datalist>
            </div>
            <div style={{ gridColumn: 'span 2' }}>
              <label style={lbl}>Dosage *</label>
              <div style={{ display: 'flex' }}>
                <input
                  style={{ ...inp, borderRight: 'none', borderTopRightRadius: 0, borderBottomRightRadius: 0, flex: 1 }}
                  value={newMedication.dosage}
                  onChange={e => setNewMedication({ ...newMedication, dosage: e.target.value })}
                  placeholder="e.g. 500, 3.5 ml, or 400mg / 50mg / 5 ml"
                />
                <select
                  style={{ ...inp, borderLeft: '1px solid var(--admin-card-border, #cbd5e1)', borderTopLeftRadius: 0, borderBottomLeftRadius: 0, width: '115px', background: 'var(--admin-card-bg, #f8fafc)', color: 'var(--admin-text, #1e293b)', opacity: availableDosageUnits.length === 1 ? 0.85 : 1, cursor: availableDosageUnits.length === 1 ? 'default' : 'pointer' }}
                  value={newMedication.dosage_unit}
                  disabled={availableDosageUnits.length === 1}
                  onChange={e => handleDosageUnitChange(e.target.value)}
                >
                  {availableDosageUnits.map(unit => (
                    <option key={unit} value={unit}>
                      {unit === 'custom' ? (parsedUnitValues.custom ? 'Strength' : 'Custom / None') : unit}
                    </option>
                  ))}
                </select>
              </div>
              {Object.keys(parsedUnitValues).length > 0 && (
                <div style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted, #94a3b8)', marginTop: 4 }}>
                  {availableDosageUnits.length > 1
                    ? `Available units for selected medicine: ${availableDosageUnits.map(u => (u === 'custom' ? 'Combo' : u)).join(' / ')}`
                    : `Auto-filled from medicine (${availableDosageUnits[0] === 'custom' ? 'combo strength' : availableDosageUnits[0]})`}
                </div>
              )}
            </div>

            {!isInitialErAdmission && (
              <>
                <div><label style={lbl}>Frequency</label><input type="number" min="1" style={inp} value={newMedication.frequency} onChange={e => handleMedicationChange('frequency', e.target.value)} /></div>
                <div><label style={lbl}>Freq Unit</label>
                  <select style={inp} value={newMedication.frequency_unit} onChange={e => handleMedicationChange('frequency_unit', e.target.value)}>
                    <option value="hourly">Hourly</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
                  </select>
                </div>
                <div style={{ gridColumn: 'span 2' }}><label style={lbl}>Duration *</label><input style={inp} value={newMedication.duration} onChange={e => handleMedicationChange('duration', e.target.value)} placeholder="e.g. 7 Days" /></div>
              </>
            )}

            <div><label style={lbl}>Route</label>
              <select style={inp} value={newMedication.route} onChange={e => handleMedicationChange('route', e.target.value)}>
                <option>oral</option><option>IV</option><option>IM</option><option>SC</option><option>topical</option><option>inhalation</option>
              </select>
            </div>
            <div><label style={lbl}>Start Time</label><input type="time" style={inp} value={newMedication.start_time || ''} onChange={e => handleMedicationChange('start_time', e.target.value)} /></div>
            {!isInitialErAdmission && (
              <div><label style={lbl}>Interval (hrs)</label><input type="number" step="0.5" style={inp} value={newMedication.interval_hours || ''} onChange={e => handleMedicationChange('interval_hours', e.target.value)} placeholder="e.g. 24" /></div>
            )}
            <div style={{ gridColumn: isInitialErAdmission ? 'span 2' : 'span 1' }}><label style={lbl}>Instructions</label><input style={inp} value={newMedication.instructions} onChange={e => handleMedicationChange('instructions', e.target.value)} placeholder="Take after meals" /></div>
          </div>

          <button onClick={addPrescriptionItem} style={{ ...actionBtn, background: '#10b981', color: '#fff' }}>
            <Plus size={16} /> Add to Prescription List
          </button>

          <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid var(--admin-card-border, #cbd5e1)' }}>
            {prescriptionItems.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <h4 style={{ margin: '0 0 12px 0', color: 'var(--admin-text, #334155)' }}>Prescribed Medications ({prescriptionItems.length})</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {prescriptionItems.map(item => (
                    <div key={item.id} style={{ padding: '12px 16px', background: 'var(--admin-card-bg, #fff)', borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--admin-card-border, #e2e8f0)', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--admin-text, #0f172a)', marginBottom: 4 }}>{item.medication_name}</div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)' }}>
                          {isInitialErAdmission
                            ? `${item.dosage} • Route: ${item.route}${item.start_time ? ` • Start: ${item.start_time}` : ''} • Initial 24-Hr Dose`
                            : `${item.dosage} • ${item.frequency_unit === 'hourly' && item.interval_hours ? `Every ${item.interval_hours} hrs` : `${item.frequency}x ${item.frequency_unit}`} ${item.duration ? `for ${item.duration}` : ''} • Route: ${item.route}`}
                        </div>
                        {item.instructions && <div style={{ fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)', marginTop: 4 }}><i>"{item.instructions}"</i></div>}
                      </div>
                      <button onClick={() => removePrescriptionItem(item.id)} style={{ background: 'rgba(239, 68, 68, 0.14)', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '8px', borderRadius: '50%' }}><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ display: 'flex', gap: 16 }}>
                <button
                  onClick={() => {
                    if (isInitialErAdmission) requestAdmissionConsultation();
                    else completeInpatientConsultation(false);
                  }}
                  disabled={submittingAdmission}
                  style={{ ...actionBtn, background: '#10b981', color: '#fff', flex: 1, padding: '12px' }}
                >
                  <CheckCircle size={16} /> {isInitialErAdmission ? 'Save 24-Hr Prescription & Request Admission' : 'Save Prescription & Complete Session'}
                </button>
                {selectedRecord?.admission_id && (
                  <button type="button" onClick={openDischargeModalFromSession} style={{ ...actionBtn, background: '#f59e0b', color: '#fff', flex: 1, padding: '12px' }}>
                    <LogOut size={16} /> Request Discharge
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
        <TransferModals
          mode={transferModal.mode}
          admission={transferModal.admission}
          onClose={() => setTransferModal({ mode: null, admission: null })}
          onCompleted={(msg) => {
            setSuccess(msg);
            fetchData();
            setTimeout(() => setSuccess(''), 3500);
          }}
        />

        {renderDischargeModal()}
      </div>
    );
  }

  function renderDischargeModal() {
    if (!showDischargeModal || !selectedRecord) return null;
    return (
      <div className="modal-overlay" onClick={() => !submittingDischarge && setShowDischargeModal(false)}>
        <div className="modal pmed-form-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div>
              <h3>Discharge &amp; Clinical Face Sheet Summary</h3>
              <p className="modal-subtitle">
                Complete final clinical outcomes for <strong>{selectedRecord.patient?.first_name} {selectedRecord.patient?.last_name}</strong> before Info Desk clearance.
              </p>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={() => !submittingDischarge && setShowDischargeModal(false)}
              aria-label="Close modal"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
            </button>
          </div>
          <form onSubmit={submitDischargeFromSession} className="modal-form">
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, alignItems: 'start' }}>
                <div className="modal-form-group" style={{ marginBottom: 0 }}>
                  <label>Final Diagnosis *</label>
                  <input
                    style={inp}
                    value={dischargeForm.final_diagnosis}
                    onChange={(e) => setDischargeForm((prev) => ({ ...prev, final_diagnosis: e.target.value }))}
                    placeholder="Final clinical diagnosis"
                    required
                  />
                </div>
                <IcdCodeAutoField
                  diagnosis={dischargeForm.final_diagnosis}
                  procedure={dischargeForm.surgical_procedure}
                  value={dischargeForm.icd_code}
                  onChange={(code) => setDischargeForm((prev) => ({ ...prev, icd_code: code }))}
                  inputStyle={inp}
                  resetKey={`${selectedRecord.admission_id}-${showDischargeModal}`}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="modal-form-group" style={{ marginBottom: 0 }}>
                  <label>Condition on Discharge</label>
                  <select
                    style={inp}
                    value={dischargeForm.condition_at_discharge}
                    onChange={(e) => setDischargeForm((prev) => ({ ...prev, condition_at_discharge: e.target.value }))}
                  >
                    {CONDITION_ON_DISCHARGE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div className="modal-form-group" style={{ marginBottom: 0 }}>
                  <label>Disposition</label>
                  <select
                    style={inp}
                    value={dischargeForm.discharge_disposition}
                    onChange={(e) => setDischargeForm((prev) => ({ ...prev, discharge_disposition: e.target.value }))}
                  >
                    {DISCHARGE_DISPOSITION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="modal-form-group" style={{ marginBottom: 0 }}>
                <label>Complication</label>
                <input
                  style={inp}
                  value={dischargeForm.complication}
                  onChange={(e) => setDischargeForm((prev) => ({ ...prev, complication: e.target.value }))}
                  placeholder="None / specify complications if any"
                />
              </div>

              <div className="modal-form-group" style={{ marginBottom: 0 }}>
                <label>Surgical Procedure / Pathological Reports</label>
                <textarea
                  style={inp}
                  rows={2}
                  value={dischargeForm.surgical_procedure}
                  onChange={(e) => setDischargeForm((prev) => ({ ...prev, surgical_procedure: e.target.value }))}
                  placeholder="Procedures performed or pathology findings (leave blank if none)..."
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
                <div className="modal-form-group" style={{ marginBottom: 0 }}>
                  <label>Follow-Up Date</label>
                  <input
                    type="date"
                    style={inp}
                    value={dischargeForm.follow_up_date}
                    onChange={(e) => setDischargeForm((prev) => ({ ...prev, follow_up_date: e.target.value }))}
                  />
                </div>
                <div className="modal-form-group" style={{ marginBottom: 0 }}>
                  <label>Home Medication / Follow-up Instructions</label>
                  <input
                    style={inp}
                    value={dischargeForm.follow_up_instructions}
                    onChange={(e) => setDischargeForm((prev) => ({ ...prev, follow_up_instructions: e.target.value }))}
                    placeholder="Return for OPD follow-up, diet, meds..."
                  />
                </div>
              </div>

              <div className="modal-form-group" style={{ marginBottom: 0 }}>
                <label>Discharge Summary</label>
                <textarea
                  style={inp}
                  rows={2}
                  value={dischargeForm.discharge_summary}
                  onChange={(e) => setDischargeForm((prev) => ({ ...prev, discharge_summary: e.target.value }))}
                  placeholder="Clinical course summary upon discharge..."
                />
              </div>
            </div>
            <div className="modal-footer" style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={submittingDischarge}
                onClick={() => setShowDischargeModal(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingDischarge}
                style={{ ...actionBtn, background: '#f59e0b', color: '#fff', padding: '10px 18px' }}
              >
                <LogOut size={16} /> {submittingDischarge ? 'Submitting...' : 'Submit Discharge Request'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  function renderModalBody() {
    const isAdmitted = Boolean(selectedRecord.admission_id || selectedRecord.admission);
    const isDirectAdmissionInitial = isAdmitted && selectedRecord.consultation_type === 'inpatient_initial';
    const isInpatientWardFollowup = isAdmitted && !isDirectAdmissionInitial;
    const roomInfo = selectedRecord.admission?.room || (selectedRecord.room ? selectedRecord.room : null);

    return (
      <div style={{ maxWidth: 1000, margin: '0 auto', paddingBottom: 60 }}>
        <button
          onClick={() => setModal(null)}
          style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.9rem', fontWeight: 600, marginBottom: 24, padding: 0 }}
        >
          <ArrowLeft size={16} /> Back to Dashboard
        </button>

        {success && <div style={{ padding: '12px 16px', background: 'rgba(34, 197, 94, 0.12)', border: '1px solid rgba(34, 197, 94, 0.25)', color: '#22c55e', borderRadius: 8, marginBottom: 24, fontWeight: 600 }}>{success}</div>}
        {error && <div style={{ padding: '12px 16px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#f87171', borderRadius: 8, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}><AlertCircle size={18} /> {error}</div>}

        <div style={{ background: 'var(--admin-card-bg, #fff)', borderRadius: 12, boxShadow: 'var(--admin-shadow)', border: '1px solid var(--admin-card-border, #e2e8f0)', overflow: 'hidden' }}>
          <div style={{ background: 'var(--search-box-bg, #f8fafc)', padding: '24px 32px', borderBottom: '1px solid var(--admin-card-border, #e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <h2 style={{ margin: 0, color: 'var(--admin-text, #0f172a)', fontSize: '1.5rem', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <User size={24} color="#3b82f6" />
                  {selectedRecord.patient?.first_name} {selectedRecord.patient?.last_name}
                </h2>
                {isDirectAdmissionInitial && (
                  <span className="badge inpatient">
                    Inpatient Initial Assessment
                  </span>
                )}
                {isInpatientWardFollowup && (
                  <span className="badge active">
                    Inpatient Ward Round
                  </span>
                )}
                {!isAdmitted && (
                  <span className="badge inpatient">
                    Inpatient Assessment
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 20, color: 'var(--admin-text-muted, #64748b)', fontSize: '0.88rem', flexWrap: 'wrap' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Clock size={14} /> Date: {new Date(selectedRecord.admission?.admission_date || selectedRecord.admission_date || selectedRecord.created_at).toLocaleDateString()}</span>
                {roomInfo && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--admin-text, #1e293b)' }}>
                    <BedDouble size={14} color="#3b82f6" /> Room: {roomInfo.room_number} ({roomInfo.room_type?.replace('_', ' ')})
                  </span>
                )}
                {selectedRecord.scheduled_time && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#38bdf8' }}>
                    Scheduled Round: {new Date(selectedRecord.scheduled_time).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <span className={`badge ${sessionStatus === 'in_session' ? 'warning' : sessionStatus === 'completed' ? 'active' : 'pending'}`} style={{ fontSize: '0.85rem', padding: '6px 16px' }}>
                Status: {sessionStatus.replace('_', ' ').toUpperCase()}
              </span>

              {sessionStatus === 'not_started' && (
                <button onClick={startSession} style={{ ...actionBtn, background: '#3b82f6', color: '#fff', marginTop: 12, width: '100%' }}>
                  Start Session
                </button>
              )}
              {sessionStatus === 'completed' && (
                <button onClick={startSession} style={{ ...actionBtn, background: '#f59e0b', color: '#fff', marginTop: 12, width: '100%' }}>
                  Reopen Session
                </button>
              )}
            </div>
          </div>

          <div style={{ padding: '32px' }}>
            {sessionStatus !== 'not_started' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                {/* INPATIENT INITIAL & WARD FOLLOW-UP FORMS */}

                {/* CASE 1: INPATIENT WARD CONSULTATION FORM (FOLLOW-UP / ROUNDS) */}
                {isInpatientWardFollowup && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {/* Admitting Diagnosis */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text, #e2e8f0)' }}>
                        Admitting Diagnosis <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        style={{ ...inp, padding: '12px 16px', fontSize: '1rem', border: '1px solid #3b82f6', background: 'var(--search-box-bg, rgba(59, 130, 246, 0.08))' }}
                        value={admittingDiagnosis || diagnosis}
                        onChange={e => { setAdmittingDiagnosis(e.target.value); setDiagnosis(e.target.value); }}
                        placeholder="e.g. Acute Appendicitis with localized peritonitis"
                        disabled={sessionStatus === 'completed'}
                      />
                    </div>

                    {/* Read-only Admission Reference (H&P + Review of System + Previous Orders) */}
                    {(selectedRecord.admission_hp || selectedRecord.admission_ros || selectedRecord.admission_initial_orders) && (
                      <div style={{
                        background: 'var(--search-box-bg)',
                        border: '1px solid var(--admin-card-border)',
                        borderRadius: 12,
                        overflow: 'hidden',
                      }}>
                        <button
                          type="button"
                          onClick={() => setShowAdmissionRef(prev => !prev)}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--admin-text)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: '0.88rem',
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <ClipboardList size={16} color="#3b82f6" />
                            Admission Chart Reference (History &amp; PE, Review of System &amp; Previous Orders)
                          </span>
                          {showAdmissionRef ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </button>
                        {showAdmissionRef && (
                          <div style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {selectedRecord.admission_hp && (
                              <HistoryPhysicalExamForm value={selectedRecord.admission_hp} readOnly />
                            )}
                            {selectedRecord.admission_ros && (
                              <ReviewOfSystemForm value={selectedRecord.admission_ros} readOnly />
                            )}
                            {selectedRecord.admission_initial_orders && (
                              <div>
                                <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: '#3b82f6', marginBottom: 8 }}>
                                  Previous Doctors Progress Notes &amp; Orders
                                  {selectedRecord.admission_last_round_date
                                    ? ` (${new Date(selectedRecord.admission_last_round_date).toLocaleDateString()})`
                                    : ''}
                                </div>
                                <ProgressNotesOrdersForm
                                  value={selectedRecord.admission_initial_orders}
                                  progressNotes={selectedRecord.admission_last_progress_notes || ''}
                                  treatmentPlan={selectedRecord.admission_last_treatment_plan || ''}
                                  vitals={selectedRecord.admission_last_vitals || undefined}
                                  isInitialAdmission={true}
                                  readOnly
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Doctors Progress Notes & Doctors Order */}
                    <ProgressNotesOrdersForm
                      value={ordersForm}
                      onChange={setOrdersForm}
                      progressNotes={progressNotes}
                      onProgressNotesChange={setProgressNotes}
                      treatmentPlan={treatmentPlan}
                      onTreatmentPlanChange={setTreatmentPlan}
                      vitals={vitals}
                      onVitalsChange={setVitals}
                      isInitialAdmission={false}
                      readOnly={sessionStatus === 'completed'}
                    />

                    {/* Additional Nursing Directives */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text, #e2e8f0)' }}>
                        Additional Doctor&apos;s Notes / Endorsement Remarks
                      </label>
                      <textarea
                        style={{ ...inp, minHeight: 75, fontSize: '0.95rem', lineHeight: '1.5' }}
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                        placeholder="Special nursing directives, monitoring precautions..."
                        disabled={sessionStatus === 'completed'}
                      />
                    </div>

                    {/* DATE OF NEXT CONSULTATION / NEXT WARD ROUND */}
                    <div style={{ background: 'var(--search-box-bg)', padding: '16px 20px', borderRadius: 10, border: '1px solid var(--admin-card-border)' }}>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Clock size={16} color="#3b82f6" /> Date of Next Consultation / Next Ward Round
                      </label>
                      <p style={{ margin: '0 0 10px 0', fontSize: '0.82rem', color: 'var(--admin-text-muted)' }}>
                        Set the date for your next consultation round. The system will automatically schedule it in your queue.
                      </p>
                      <input
                        type="date"
                        style={{ ...inp, maxWidth: 300 }}
                        min={new Date().toISOString().split('T')[0]}
                        value={nextConsultationDate}
                        onChange={e => setNextConsultationDate(e.target.value)}
                        disabled={sessionStatus === 'completed'}
                      />
                    </div>
                  </div>
                )}

                {/* CASE 2: FIRST POST-ADMISSION WARD CONSULTATION — STEP-BY-STEP 3-FORM TIMELINE */}
                {isDirectAdmissionInitial && (() => {
                  const ADMISSION_STEPS = [
                    { id: 'hp', num: 1, label: 'History & Physical Exam', subtitle: 'Chief complaint, HPI & admission PE' },
                    { id: 'ros', num: 2, label: 'Review of System', subtitle: 'Organ systems symptom checklist' },
                    { id: 'orders', num: 3, label: 'Progress Notes & Orders', subtitle: 'Vitals, diet, IVF, labs & orders' },
                  ];
                  const currentStepIdx = Math.max(0, ADMISSION_STEPS.findIndex((s) => s.id === activeAdmissionTab));
                  const currentStep = ADMISSION_STEPS[currentStepIdx] || ADMISSION_STEPS[0];
                  const goToStep = (nextId) => {
                    setActiveAdmissionTab(nextId);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  };

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                      {/* Step-by-Step Timeline Header */}
                      <div style={{
                        background: 'var(--search-box-bg)',
                        border: '1px solid var(--admin-card-border)',
                        borderRadius: 12,
                        padding: '16px 20px',
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--admin-text)' }}>
                            Initial Inpatient Charting Timeline
                          </div>
                          <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            padding: '3px 10px',
                            borderRadius: 999,
                            background: 'rgba(59, 130, 246, 0.16)',
                            color: '#60a5fa',
                            border: '1px solid rgba(59, 130, 246, 0.3)',
                          }}>
                            Step {currentStep.num} of {ADMISSION_STEPS.length}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'stretch', gap: 8, flexWrap: 'wrap' }}>
                          {ADMISSION_STEPS.map((step, idx) => {
                            const isActive = idx === currentStepIdx;
                            const isDone = idx < currentStepIdx;
                            return (
                              <div key={step.id} style={{ display: 'flex', alignItems: 'center', flex: '1 1 190px', gap: 8 }}>
                                <button
                                  type="button"
                                  onClick={() => goToStep(step.id)}
                                  style={{
                                    flex: 1,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 10,
                                    padding: '10px 12px',
                                    borderRadius: 10,
                                    textAlign: 'left',
                                    cursor: 'pointer',
                                    border: isActive
                                      ? '1px solid #3b82f6'
                                      : isDone
                                        ? '1px solid rgba(16, 185, 129, 0.45)'
                                        : '1px solid var(--admin-card-border)',
                                    background: isActive
                                      ? 'rgba(59, 130, 246, 0.16)'
                                      : isDone
                                        ? 'rgba(16, 185, 129, 0.08)'
                                        : 'var(--admin-card-bg)',
                                    transition: 'all 0.15s ease',
                                  }}
                                >
                                  <div style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: '50%',
                                    flexShrink: 0,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '0.78rem',
                                    fontWeight: 800,
                                    background: isActive ? '#3b82f6' : isDone ? '#10b981' : 'rgba(148, 163, 184, 0.2)',
                                    color: (isActive || isDone) ? '#fff' : 'var(--admin-text-muted)',
                                  }}>
                                    {isDone ? <CheckCircle size={15} /> : step.num}
                                  </div>
                                  <div style={{ minWidth: 0 }}>
                                    <div style={{
                                      fontSize: '0.84rem',
                                      fontWeight: isActive ? 700 : 600,
                                      color: isActive ? '#60a5fa' : isDone ? '#10b981' : 'var(--admin-text)',
                                      lineHeight: 1.2,
                                    }}>
                                      {step.label}
                                    </div>
                                    <div style={{
                                      fontSize: '0.72rem',
                                      color: 'var(--admin-text-muted)',
                                      marginTop: 2,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}>
                                      {step.subtitle}
                                    </div>
                                  </div>
                                </button>
                                {idx < ADMISSION_STEPS.length - 1 && (
                                  <div
                                    style={{
                                      width: 18,
                                      height: 2,
                                      flexShrink: 0,
                                      background: isDone ? '#10b981' : 'var(--admin-card-border)',
                                    }}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Admitting Diagnosis (shown at top so doctor sees/edits anytime) */}
                      <div>
                        <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text)' }}>
                          Admitting Diagnosis <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <input
                          style={{ ...inp, padding: '12px 16px', fontSize: '1rem', border: '1px solid #3b82f6', background: 'var(--search-box-bg)' }}
                          value={admittingDiagnosis || diagnosis}
                          onChange={e => { setAdmittingDiagnosis(e.target.value); setDiagnosis(e.target.value); }}
                          placeholder="e.g. Community-Acquired Pneumonia, Moderate Risk"
                          disabled={sessionStatus === 'completed'}
                        />
                      </div>

                      {activeAdmissionTab === 'hp' && (
                        <HistoryPhysicalExamForm
                          value={hpForm}
                          onChange={setHpForm}
                          chiefComplaint={chiefComplaint}
                          onChiefComplaintChange={setChiefComplaint}
                          vitals={vitals}
                          onVitalsChange={setVitals}
                          readOnly={sessionStatus === 'completed'}
                        />
                      )}

                      {activeAdmissionTab === 'ros' && (
                        <ReviewOfSystemForm
                          value={rosForm}
                          onChange={setRosForm}
                          readOnly={sessionStatus === 'completed'}
                        />
                      )}

                      {activeAdmissionTab === 'orders' && (
                        <>
                          <ProgressNotesOrdersForm
                            value={ordersForm}
                            onChange={setOrdersForm}
                            progressNotes={progressNotes}
                            onProgressNotesChange={setProgressNotes}
                            treatmentPlan={treatmentPlan}
                            onTreatmentPlanChange={setTreatmentPlan}
                            vitals={vitals}
                            onVitalsChange={setVitals}
                            isInitialAdmission={true}
                            readOnly={sessionStatus === 'completed'}
                          />
                          <div>
                            <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text)' }}>
                              Additional Clinical Directives &amp; Doctor&apos;s Notes
                            </label>
                            <textarea
                              style={{ ...inp, minHeight: 75 }}
                              value={notes}
                              onChange={e => setNotes(e.target.value)}
                              placeholder="Additional nursing instructions, endorsement notes..."
                              disabled={sessionStatus === 'completed'}
                            />
                          </div>

                          {/* Date of Next Consultation */}
                          <div style={{ background: 'var(--search-box-bg)', padding: '16px 20px', borderRadius: 10, border: '1px solid var(--admin-card-border)' }}>
                            <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Clock size={16} color="#3b82f6" /> Date of Next Consultation / Next Ward Round
                            </label>
                            <p style={{ margin: '0 0 10px 0', fontSize: '0.82rem', color: 'var(--admin-text-muted)' }}>
                              Set the date for your next ward consultation. Subsequent rounds will open Doctors Progress Notes / Orders directly.
                            </p>
                            <input type="date" style={{ ...inp, maxWidth: 300 }} min={new Date().toISOString().split('T')[0]} value={nextConsultationDate} onChange={e => setNextConsultationDate(e.target.value)} disabled={sessionStatus === 'completed'} />
                          </div>
                        </>
                      )}

                      {/* Step-by-Step Timeline Footer Controls */}
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 12,
                        padding: '14px 18px',
                        borderRadius: 10,
                        background: 'var(--search-box-bg)',
                        border: '1px solid var(--admin-card-border)',
                      }}>
                        <div>
                          {currentStepIdx > 0 ? (
                            <button
                              type="button"
                              onClick={() => goToStep(ADMISSION_STEPS[currentStepIdx - 1].id)}
                              className="action-btn outline"
                              style={{ gap: 6, padding: '9px 14px', fontSize: '0.86rem' }}
                            >
                              <ArrowLeft size={15} /> Back: {ADMISSION_STEPS[currentStepIdx - 1].label}
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.82rem', color: 'var(--admin-text-muted)', fontWeight: 600 }}>
                              Step 1 of 3 &bull; History &amp; Physical Examination
                            </span>
                          )}
                        </div>

                        <div>
                          {currentStepIdx < ADMISSION_STEPS.length - 1 ? (
                            <button
                              type="button"
                              onClick={() => goToStep(ADMISSION_STEPS[currentStepIdx + 1].id)}
                              style={{ ...actionBtn, background: '#3b82f6', color: '#fff', padding: '10px 18px', fontSize: '0.88rem' }}
                            >
                              Next: {ADMISSION_STEPS[currentStepIdx + 1].label} <ArrowRight size={15} />
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.82rem', color: '#10b981', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <CheckCircle size={15} /> Step 3 of 3 &bull; Complete chart &amp; submit below
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* CASE 3: INITIAL INPATIENT ASSESSMENT FORM (PRE-ROOM ASSIGNMENT) */}
                {!isAdmitted && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {selectedRecord.notes && (
                      <div style={{ padding: 16, background: 'var(--search-box-bg, #f8fafc)', borderRadius: 8, borderLeft: '4px solid #64748b' }}>
                        <label style={{ ...lbl, fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)' }}>Triage / Initial Notes</label>
                        <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--admin-text, #334155)', lineHeight: '1.5', whiteSpace: 'pre-wrap' }}>{selectedRecord.notes}</p>
                      </div>
                    )}

                    {/* Vital Signs */}
                    <div style={{ background: 'var(--search-box-bg, #f8fafc)', padding: 20, borderRadius: 10, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                      <label style={{ ...lbl, fontSize: '0.95rem', fontWeight: 600, color: 'var(--admin-text, #1e293b)', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Activity size={18} color="#3b82f6" /> Vital Signs (V/S)
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12 }}>
                        <div><span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--admin-text-muted, #64748b)', display: 'block', marginBottom: 4 }}>BP (mmHg)</span><input style={inp} placeholder="e.g. 120/80" value={vitals.bp || ''} onChange={e => setVitals({ ...vitals, bp: e.target.value })} disabled={sessionStatus === 'completed'} /></div>
                        <div><span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--admin-text-muted, #64748b)', display: 'block', marginBottom: 4 }}>RR (breaths/min)</span><input style={inp} placeholder="e.g. 20" type="number" value={vitals.rr || ''} onChange={e => setVitals({ ...vitals, rr: e.target.value })} disabled={sessionStatus === 'completed'} /></div>
                        <div><span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--admin-text-muted, #64748b)', display: 'block', marginBottom: 4 }}>WT (kg)</span><input style={inp} placeholder="e.g. 70" type="number" step="0.1" value={vitals.wt || ''} onChange={e => setVitals({ ...vitals, wt: e.target.value })} disabled={sessionStatus === 'completed'} /></div>
                        <div><span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--admin-text-muted, #64748b)', display: 'block', marginBottom: 4 }}>PR (bpm)</span><input style={inp} placeholder="e.g. 80" type="number" value={vitals.pr || vitals.hr || ''} onChange={e => setVitals({ ...vitals, pr: e.target.value, hr: e.target.value })} disabled={sessionStatus === 'completed'} /></div>
                        <div><span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--admin-text-muted, #64748b)', display: 'block', marginBottom: 4 }}>T (°C)</span><input style={inp} placeholder="e.g. 36.5" type="number" step="0.1" value={vitals.temp || ''} onChange={e => setVitals({ ...vitals, temp: e.target.value })} disabled={sessionStatus === 'completed'} /></div>
                        <div><span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--admin-text-muted, #64748b)', display: 'block', marginBottom: 4 }}>HT (cm)</span><input style={inp} placeholder="e.g. 165" type="number" step="0.1" value={vitals.ht || ''} onChange={e => setVitals({ ...vitals, ht: e.target.value })} disabled={sessionStatus === 'completed'} /></div>
                        <div><span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--admin-text-muted, #64748b)', display: 'block', marginBottom: 4 }}>O2 SAT (%)</span><input style={inp} placeholder="e.g. 98" type="number" value={vitals.o2_sat || ''} onChange={e => setVitals({ ...vitals, o2_sat: e.target.value })} disabled={sessionStatus === 'completed'} /></div>
                      </div>
                    </div>

                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600 }}>Chief Complaint</label>
                      <input style={{ ...inp, padding: '12px 16px', fontSize: '1rem' }} placeholder="e.g. Headache, fever..." value={chiefComplaint} onChange={e => setChiefComplaint(e.target.value)} disabled={sessionStatus === 'completed'} />
                    </div>

                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600 }}>Primary Diagnosis *</label>
                      <input style={{ ...inp, padding: '12px 16px', fontSize: '1rem', border: '1px solid #3b82f6', background: 'var(--search-box-bg, rgba(59, 130, 246, 0.05))' }} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} placeholder="e.g. Hypertension Stage 2" disabled={sessionStatus === 'completed'} />
                    </div>

                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600 }}>Doctor Notes</label>
                      <textarea style={{ ...inp, minHeight: 90 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Clinical directives..." disabled={sessionStatus === 'completed'} />
                    </div>
                  </div>
                )}

                {/* NEXT STEPS BAR (for initial admission charting, show final save/action buttons on Step 3) */}
                {sessionStatus === 'in_session' && !showPrescriptionForm && (!isDirectAdmissionInitial || activeAdmissionTab === 'orders') && (
                  <div style={{ background: 'var(--search-box-bg, #f8fafc)', border: '1px solid var(--admin-card-border, #e2e8f0)', borderRadius: 8, padding: 24, marginTop: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <h4 style={{ margin: 0, color: 'var(--admin-text, #334155)' }}>
                        {isAdmitted ? 'Inpatient Consultation Actions' : 'Next Steps'}
                      </h4>
                    </div>

                    {!isAdmitted ? (
                      /* INITIAL ER ADMISSION ASSESSMENT BUTTONS */
                      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => setShowPrescriptionForm(true)}
                          style={{ ...actionBtn, background: '#10b981', color: '#fff', flex: 1, minWidth: 220, padding: '12px' }}
                        >
                          <Pill size={16} /> Write Initial 24-Hr Prescription {prescriptionItems.length > 0 ? `(${prescriptionItems.length})` : ''}
                        </button>
                        <button
                          type="button"
                          onClick={handleRequestAdmissionClick}
                          style={{ ...actionBtn, background: '#3b82f6', color: '#fff', flex: 1, minWidth: 220, padding: '12px' }}
                        >
                          <BedDouble size={16} /> Request Admission
                        </button>
                      </div>
                    ) : (
                      /* INPATIENT BUTTONS */
                      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                        <button onClick={() => completeInpatientConsultation(false)} style={{ ...actionBtn, background: '#10b981', color: '#fff', flex: 1, minWidth: 200, padding: '12px' }}>
                          <CheckCircle size={16} /> {nextConsultationDate ? 'Save Round & Schedule Next' : 'Save Inpatient Round'}
                        </button>
                        <button onClick={() => setShowPrescriptionForm(true)} style={{ ...actionBtn, background: '#3b82f6', color: '#fff', flex: 1, minWidth: 200, padding: '12px' }}>
                          <Pill size={16} /> Prescribe In-Hospital Meds
                        </button>
                        <button onClick={() => completeInpatientConsultation(true)} style={{ ...actionBtn, background: '#8b5cf6', color: '#fff', flex: 1, minWidth: 180, padding: '12px' }}>
                          <Send size={16} /> Handover Orders
                        </button>
                        {selectedRecord.admission && (
                          <>
                            <button
                              type="button"
                              onClick={() => setTransferModal({ mode: 'room_transfer', admission: { ...selectedRecord.admission, patient: selectedRecord.patient } })}
                              style={{ ...actionBtn, background: '#0ea5e9', color: '#fff', flex: 1, minWidth: 160, padding: '12px' }}
                            >
                              <ArrowRightLeft size={16} /> Move Room
                            </button>
                            <button
                              type="button"
                              onClick={() => setTransferModal({
                                mode: selectedRecord.admission?.status === 'pending_transfer' ? 'external_transfer_confirm' : 'external_transfer',
                                admission: { ...selectedRecord.admission, patient: selectedRecord.patient },
                              })}
                              style={{ ...actionBtn, background: '#d97706', color: '#fff', flex: 1, minWidth: 170, padding: '12px' }}
                            >
                              <Ambulance size={16} /> {selectedRecord.admission?.status === 'pending_transfer' ? 'Confirm Calapan Transfer' : 'Refer / Transfer Out'}
                            </button>
                          </>
                        )}
                        <button type="button" onClick={openDischargeModalFromSession} style={{ ...actionBtn, background: '#f59e0b', color: '#fff', flex: 1, minWidth: 180, padding: '12px' }}>
                          <LogOut size={16} /> Request Discharge
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {sessionStatus === 'in_session' && showPrescriptionForm && renderPrescriptionForm()}

              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
                <Stethoscope size={48} color="#cbd5e1" style={{ marginBottom: 16 }} />
                <p style={{ fontSize: '1.1rem', margin: 0 }}>Start the session to begin clinical evaluation.</p>
              </div>
            )}
          </div>
        </div>

        {showAdmissionConfirm && (
          <div className="modal-overlay" onClick={() => !submittingAdmission && setShowAdmissionConfirm(false)}>
            <div className="modal pmed-form-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h3>Confirm Admission Request</h3>
                  <p className="modal-subtitle">
                    Forward this patient to Information Desk for room &amp; bed assignment?
                  </p>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => !submittingAdmission && setShowAdmissionConfirm(false)}
                  aria-label="Close modal"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                </button>
              </div>
              <div className="modal-body" style={{ fontSize: '0.9rem', color: 'var(--admin-text-muted)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ margin: 0 }}>
                  Once Information Desk processes admission for{' '}
                  <strong style={{ color: 'var(--admin-text)' }}>
                    {selectedRecord.patient?.first_name} {selectedRecord.patient?.last_name}
                  </strong>
                  , your next consultation will open the full inpatient admission chart (History &amp; PE, Review of System, and Doctors Progress Notes / Orders).
                </p>
                {prescriptionItems.length > 0 ? (
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#10b981', fontSize: '0.84rem', fontWeight: 600 }}>
                    {prescriptionItems.length} initial 24-hour medication item{prescriptionItems.length > 1 ? 's' : ''} will be submitted together with this admission request.
                  </div>
                ) : (
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.3)', color: '#fbbf24', fontSize: '0.84rem' }}>
                    No initial 24-hour medications added yet. You can add them now for Pharmacy / ER nursing administration or proceed without medications.
                  </div>
                )}
              </div>
              <div className="modal-footer" style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  disabled={submittingAdmission}
                  onClick={() => setShowAdmissionConfirm(false)}
                >
                  Cancel
                </button>
                {prescriptionItems.length === 0 && (
                  <button
                    type="button"
                    disabled={submittingAdmission}
                    onClick={() => {
                      setShowAdmissionConfirm(false);
                      setShowPrescriptionForm(true);
                    }}
                    style={{ ...actionBtn, background: '#10b981', color: '#fff', padding: '10px 14px' }}
                  >
                    <Pill size={16} /> Write 24-Hr Prescription First
                  </button>
                )}
                <button
                  type="button"
                  disabled={submittingAdmission}
                  onClick={requestAdmissionConsultation}
                  style={{ ...actionBtn, background: '#3b82f6', color: '#fff', padding: '10px 18px' }}
                >
                  <BedDouble size={16} /> {submittingAdmission ? 'Submitting...' : prescriptionItems.length > 0 ? 'Confirm & Submit with 24-Hr Rx' : 'Request Without Rx'}
                </button>
              </div>
            </div>
          </div>
        )}
        <TransferModals
          mode={transferModal.mode}
          admission={transferModal.admission}
          onClose={() => setTransferModal({ mode: null, admission: null })}
          onCompleted={(msg) => {
            setSuccess(msg);
            fetchData();
            setTimeout(() => setSuccess(''), 3500);
          }}
        />

        {renderDischargeModal()}
      </div>
    );
  }

  if (modal) return renderModalBody();

  return (
    <>
      <div className="id-card">
        {/* Queue Header & Search Toolbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--admin-card-border, #e2e8f0)', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 24 }}>
            <div
              style={{
                padding: '12px 4px',
                borderBottom: '2px solid var(--admin-accent, #3b82f6)',
                color: 'var(--admin-accent, #3b82f6)',
                fontWeight: 600,
                fontSize: '0.95rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <span>Consultation Queue</span>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: 22,
                height: 22,
                padding: '0 6px',
                borderRadius: 11,
                fontSize: '0.75rem',
                fontWeight: 700,
                background: 'rgba(56, 189, 248, 0.16)',
                color: 'var(--admin-accent, #38bdf8)',
                border: '1px solid rgba(56, 189, 248, 0.35)'
              }}>
                {consultations.length}
              </span>
            </div>
          </div>

          <div style={{ position: 'relative', marginBottom: 8 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--admin-text-muted, #94a3b8)' }} />
            <input
              placeholder="Search patient..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{
                padding: '8px 12px 8px 36px',
                border: '1px solid var(--admin-card-border, #e2e8f0)',
                borderRadius: 8,
                fontSize: '0.9rem',
                width: 220,
                background: 'var(--search-box-bg, #f8fafc)',
                color: 'var(--admin-text, #1e293b)'
              }}
            />
          </div>
        </div>

        <div className="id-table-container">
          <table className="id-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Type / Location</th>
                <th>Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" style={{ textAlign: 'center', padding: 32 }}>Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="5" style={{ textAlign: 'center', padding: 32, color: 'var(--admin-text-muted, #94a3b8)' }}>No records found.</td></tr>
              ) : paginatedConsultations.map(a => {
                const isItemAdmitted = Boolean(a.admission_id || a.admission || a.consultation_type?.startsWith('inpatient'));
                const isInitial = a.consultation_type === 'inpatient_initial';
                const roomNum = a.admission?.room?.room_number || a.patient?.admissions?.[0]?.room?.room_number;
                const rowStatus = a.consultation_status || a.status;
                const typeLabel = a.admission_required
                  ? 'ER / Admission Request'
                  : (isInitial ? 'Inpatient Initial' : 'Ward Round');
                return (
                  <tr key={a.id}>
                    <td><strong>{a.patient?.first_name} {a.patient?.last_name}</strong></td>
                    <td>
                      {isItemAdmitted ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span className={`badge ${isInitial ? 'inpatient' : 'active'}`}>
                            {typeLabel}
                          </span>
                          {roomNum && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted, #64748b)', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <BedDouble size={12} color="#3b82f6" /> Room {roomNum}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="badge inpatient">
                          {a.admission_required ? 'ER / Admission Request' : 'Inpatient Assessment'}
                        </span>
                      )}
                    </td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)' }}>
                      {a.scheduled_time && rowStatus === 'waiting'
                        ? `Sched: ${new Date(a.scheduled_time).toLocaleDateString()}`
                        : new Date(rowStatus === 'completed' || rowStatus === 'admitted' ? a.updated_at : a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td>
                      <span className={`badge ${
                        rowStatus === 'in_session'
                          ? 'warning'
                          : (rowStatus === 'completed' || rowStatus === 'admitted')
                          ? 'active'
                          : 'pending'
                      }`}>
                        {rowStatus === 'in_session'
                          ? 'In Session'
                          : rowStatus === 'completed'
                          ? 'Completed'
                          : rowStatus === 'admitted'
                          ? 'Admitted'
                          : 'Waiting'}
                      </span>
                    </td>
                    <td>
                      <button className="action-btn primary" onClick={() => openConsultationSession(a)} style={{ fontSize: '0.85rem' }}>
                        <Stethoscope size={14} /> Open Form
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
          totalItems={filtered.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          itemName="consultations"
        />
      </div>
    </>
  );
}

const lbl = { display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--admin-text-muted, #475569)', marginBottom: 8 };
const inp = { width: '100%', padding: '10px 14px', border: '1px solid var(--admin-card-border, #cbd5e1)', borderRadius: 6, fontSize: '0.9rem', boxSizing: 'border-box', background: 'var(--admin-card-bg, #fff)', color: 'var(--admin-text, #1e293b)', transition: 'border-color 0.2s', outline: 'none' };
const actionBtn = { padding: '10px 16px', borderRadius: 6, border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center', transition: 'background-color 0.2s' };
