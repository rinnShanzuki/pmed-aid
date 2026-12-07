import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useRealtimeSync } from '../../contexts/RealtimeSyncContext';
import { Stethoscope, Search, Plus, Save, CheckCircle, LogOut, AlertCircle, Pill, ArrowLeft, Trash2, User, Clock, FileText, BedDouble, Send, Activity, Ambulance, ArrowRightLeft } from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import TransferModals from '../../components/common/TransferModals';
import { validateMedicationItem, validateVitalSigns } from '../../utils/validation';

export default function Consultations() {
  const { on, off } = useRealtimeSync();
  const [consultations, setConsultations] = useState([]);
  const [counts, setCounts] = useState({ queue: 0, completed: 0 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('queue');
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
  const [sessionStatus, setSessionStatus] = useState('not_started');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  // Prescription form states
  const [prescriptionItems, setPrescriptionItems] = useState([]);
  const [newMedication, setNewMedication] = useState({ medication_name: '', dosage: '', dosage_unit: 'mg', frequency: 1, frequency_unit: 'daily', duration: '', route: 'oral', instructions: '', start_time: '', interval_hours: '24' });
  const [medications, setMedications] = useState([]);
  const [showPrescriptionForm, setShowPrescriptionForm] = useState(false);

  // Handover & transfer flow states
  const [actionDialog, setActionDialog] = useState(null); // 'outpatient' | 'admission' | 'session' | null
  const [pendingSubmitAction, setPendingSubmitAction] = useState(null);
  const [transferModal, setTransferModal] = useState({ mode: null, admission: null });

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
  }, [activeTab, on, off]);

  async function fetchMedications() {
    try {
      const { data } = await api.get('/medications');
      setMedications(data.data || []);
    } catch (err) { console.error(err); }
  }

  async function fetchData() {
    setLoading(true);
    try {
      const [queueRes, completedRes] = await Promise.all([
        api.get('/consultations', { params: { status: 'waiting,in_session' } }),
        api.get('/consultations', { params: { status: 'completed,admitted' } }),
      ]);
      const queueList = queueRes.data?.data || [];
      const completedList = completedRes.data?.data || [];
      setCounts({
        queue: queueList.length,
        completed: completedList.length,
      });
      setConsultations(activeTab === 'queue' ? queueList : completedList);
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
    setNextConsultationDate(consultation.next_consultation_date ? new Date(consultation.next_consultation_date).toISOString().split('T')[0] : '');
    setChiefComplaint(consultation.chief_complaint || '');
    const v = consultation.vital_signs || {};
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
    setError(''); setSuccess(''); setShowPrescriptionForm(false);
    setActionDialog(null); setPendingSubmitAction(null);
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
    const medErr = validateMedicationItem(draft, { requireDuration: true });
    if (medErr) return { error: medErr };
    const val = draft.dosage.trim();
    const unit = draft.dosage_unit;
    const formattedDosage = (unit && unit !== 'custom' && !new RegExp(`\\b${unit}\\b`, 'i').test(val))
      ? `${val} ${unit}`
      : val;
    return {
      item: {
        ...draft,
        medication_name: draft.medication_name.trim(),
        dosage: formattedDosage,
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
  async function requestAdmissionConsultation(handover = false) {
    if (!diagnosis.trim()) { setError('Please enter diagnosis.'); return; }
    const vitalsErr = validateVitalSigns(vitals);
    if (vitalsErr) { setError(vitalsErr); return; }
    const itemsToSave = handover ? [] : resolveItemsBeforeSubmit();
    if (!handover && itemsToSave === null) return;
    setError('');
    try {
      if (itemsToSave.length > 0 && !handover) {
        await api.post('/prescriptions', {
          consultation_id: selectedRecord.id,
          patient_id: selectedRecord.patient_id,
          type: 'in_hospital',
          notes: notes || 'Admission prescription',
          items: itemsToSave.map(({ id, ...item }) => item)
        });
      }
      await api.post(`/consultations/${selectedRecord.id}/request-admission`, {
        diagnosis: diagnosis.trim(), doctor_notes: notes || '', chief_complaint: chiefComplaint, vital_signs: vitals, handover
      });
      setSuccess('Admission requested successfully.');
      setModal(null); setTimeout(() => { setSuccess(''); fetchData(); }, 2000);
    } catch (err) { setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to request admission.'); }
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
        next_consultation_date: nextConsultationDate || null,
        handover
      });
      setSuccess('Inpatient consultation completed successfully' + (nextConsultationDate ? ` (Next round scheduled: ${nextConsultationDate})` : '') + '!');
      setModal(null); setTimeout(() => { setSuccess(''); fetchData(); }, 2000);
    } catch (err) { setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to complete inpatient consultation.'); }
  }

  async function requestDischargeFromSession() {
    if (!selectedRecord.admission_id) { setError('Patient is not currently admitted.'); return; }
    if (!window.confirm('Request discharge for this patient?')) return;
    const dischargeItems = showPrescriptionForm ? resolveItemsBeforeSubmit() : prescriptionItems;
    if (showPrescriptionForm && dischargeItems === null) return;
    setError('');
    try {
      if (dischargeItems.length > 0) {
        await api.post('/prescriptions', {
          consultation_id: selectedRecord.id,
          admission_id: selectedRecord.admission_id,
          patient_id: selectedRecord.patient_id,
          type: 'discharge',
          notes: notes || 'Take-home discharge medications',
          items: dischargeItems.map(({ id, ...item }) => item)
        });
      }
      await api.post(`/admissions/${selectedRecord.admission_id}/request-discharge`, {
        discharge_summary: progressNotes || notes || treatmentPlan || 'Patient stable for discharge.',
        final_diagnosis: admittingDiagnosis || diagnosis,
        follow_up_instructions: notes || 'Follow prescribed take-home medications.'
      });
      await completeInpatientConsultation(false, true);
      setSuccess('Discharge requested and inpatient session finalized!');
      setModal(null); setTimeout(() => { setSuccess(''); fetchData(); }, 2000);
    } catch (err) { setError(err.response?.data?.message || 'Failed to request discharge.'); }
  }

  const handleActionSelection = async (choice) => {
    const type = actionDialog;
    setActionDialog(null);

    if (choice === 'prescribe') {
      setPendingSubmitAction(type);
      setShowPrescriptionForm(true);
    } else if (choice === 'handover') {
      if (type === 'admission') {
        await requestAdmissionConsultation(true);
      } else {
        await completeInpatientConsultation(true);
      }
    }
  };

  const listToFilter = consultations;
  const filtered = listToFilter.filter(item => {
    if (!search) return true;
    const name = `${item.patient?.first_name} ${item.patient?.last_name}`.toLowerCase();
    return name.includes(search.toLowerCase());
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, search]);

  const paginatedConsultations = filtered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  function renderPrescriptionForm(onSubmitOutpatient, onSubmitAdmit, onSubmitDischarge, onSubmitSaveOnly) {
    return (
      <div style={{ marginTop: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 16px 0', borderBottom: '1px solid var(--admin-card-border, #e2e8f0)', paddingBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--admin-text, #1e293b)', display: 'flex', alignItems: 'center', gap: 8 }}><Pill size={18} /> Electronic Prescription</h3>
          <button onClick={() => setShowPrescriptionForm(false)} style={{ background: 'none', border: 'none', color: 'var(--admin-text-muted, #64748b)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
            Close Form
          </button>
        </div>

        <div style={{ background: 'var(--search-box-bg, #f8fafc)', padding: 24, borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16, marginBottom: 20 }}>
            <div style={{ gridColumn: 'span 2' }}><label style={lbl}>Medication *</label>
              <input style={inp} value={newMedication.medication_name} onChange={e => setNewMedication({ ...newMedication, medication_name: e.target.value })} list="med-list-doc" placeholder="e.g. Paracetamol" />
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
                  style={{ ...inp, borderLeft: '1px solid var(--admin-card-border, #cbd5e1)', borderTopLeftRadius: 0, borderBottomLeftRadius: 0, width: '100px', background: 'var(--admin-card-bg, #f8fafc)', color: 'var(--admin-text, #1e293b)' }}
                  value={newMedication.dosage_unit}
                  onChange={e => setNewMedication({ ...newMedication, dosage_unit: e.target.value })}
                >
                  <option value="mg">mg</option>
                  <option value="ml">ml</option>
                  <option value="g">g</option>
                  <option value="mcg">mcg</option>
                  <option value="IU">IU</option>
                  <option value="custom">Custom / None</option>
                </select>
              </div>
            </div>

            <div><label style={lbl}>Frequency</label><input type="number" min="1" style={inp} value={newMedication.frequency} onChange={e => handleMedicationChange('frequency', e.target.value)} /></div>
            <div><label style={lbl}>Freq Unit</label>
              <select style={inp} value={newMedication.frequency_unit} onChange={e => handleMedicationChange('frequency_unit', e.target.value)}>
                <option value="hourly">Hourly</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
              </select>
            </div>
            <div style={{ gridColumn: 'span 2' }}><label style={lbl}>Duration *</label><input style={inp} value={newMedication.duration} onChange={e => handleMedicationChange('duration', e.target.value)} placeholder="e.g. 7 Days" /></div>

            <div><label style={lbl}>Route</label>
              <select style={inp} value={newMedication.route} onChange={e => handleMedicationChange('route', e.target.value)}>
                <option>oral</option><option>IV</option><option>IM</option><option>SC</option><option>topical</option><option>inhalation</option>
              </select>
            </div>
            <div><label style={lbl}>Start Time</label><input type="time" style={inp} value={newMedication.start_time || ''} onChange={e => handleMedicationChange('start_time', e.target.value)} /></div>
            <div><label style={lbl}>Interval (hrs)</label><input type="number" step="0.5" style={inp} value={newMedication.interval_hours || ''} onChange={e => handleMedicationChange('interval_hours', e.target.value)} placeholder="e.g. 24" /></div>
            <div style={{ gridColumn: 'span 1' }}><label style={lbl}>Instructions</label><input style={inp} value={newMedication.instructions} onChange={e => handleMedicationChange('instructions', e.target.value)} placeholder="Take after meals" /></div>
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
                          {item.dosage} • {item.frequency_unit === 'hourly' && item.interval_hours ? `Every ${item.interval_hours} hrs` : `${item.frequency}x ${item.frequency_unit}`} {item.duration ? `for ${item.duration}` : ''} • Route: {item.route}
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
                    if (pendingSubmitAction === 'admission') requestAdmissionConsultation(false);
                    else completeInpatientConsultation(false);
                  }}
                  style={{ ...actionBtn, background: '#10b981', color: '#fff', flex: 1, padding: '12px' }}
                >
                  <CheckCircle size={16} /> Save Prescription & Complete Session
                </button>
                {selectedRecord?.admission_id && (
                  <button onClick={requestDischargeFromSession} style={{ ...actionBtn, background: '#f59e0b', color: '#fff', flex: 1, padding: '12px' }}>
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
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text, #1e293b)' }}>
                        Admitting Diagnosis <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        style={{ ...inp, padding: '12px 16px', fontSize: '1rem', border: '1px solid #3b82f6', background: 'var(--search-box-bg, rgba(59, 130, 246, 0.05))' }}
                        value={admittingDiagnosis}
                        onChange={e => setAdmittingDiagnosis(e.target.value)}
                        placeholder="e.g. Acute Appendicitis with localized peritonitis"
                        disabled={sessionStatus === 'completed'}
                      />
                    </div>

                    {/* Daily Progress Notes */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text, #1e293b)' }}>
                        Daily Progress Notes (Ward Round Findings)
                      </label>
                      <textarea
                        style={{ ...inp, minHeight: 110, fontSize: '0.95rem', lineHeight: '1.5' }}
                        value={progressNotes}
                        onChange={e => setProgressNotes(e.target.value)}
                        placeholder="Subjective complaints, objective round findings, patient clinical progression..."
                        disabled={sessionStatus === 'completed'}
                      />
                    </div>

                    {/* Treatment Plan */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: '#1e293b' }}>
                        Inpatient Treatment Plan
                      </label>
                      <textarea
                        style={{ ...inp, minHeight: 90, fontSize: '0.95rem', lineHeight: '1.5' }}
                        value={treatmentPlan}
                        onChange={e => setTreatmentPlan(e.target.value)}
                        placeholder="Active treatment protocols, surgical directives, diet, IVF orders..."
                        disabled={sessionStatus === 'completed'}
                      />
                    </div>

                    {/* General Clinical Directives */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: '#1e293b' }}>
                        Clinical Orders & Doctor's Notes
                      </label>
                      <textarea
                        style={{ ...inp, minHeight: 80, fontSize: '0.95rem', lineHeight: '1.5' }}
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                        placeholder="Special nursing directives, monitoring precautions..."
                        disabled={sessionStatus === 'completed'}
                      />
                    </div>

                    {/* DATE OF NEXT CONSULTATION / NEXT WARD ROUND */}
                    <div style={{ background: '#f8fafc', padding: '16px 20px', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: '#1e293b', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Clock size={16} color="#3b82f6" /> Date of Next Consultation / Next Ward Round
                      </label>
                      <p style={{ margin: '0 0 10px 0', fontSize: '0.82rem', color: '#64748b' }}>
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

                {/* CASE 2: DIRECT ADMISSION INITIAL INTAKE FORM */}
                {isDirectAdmissionInitial && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '12px 16px', color: '#92400e', fontSize: '0.88rem' }}>
                      <strong>Direct Inpatient Admission:</strong> Complete initial baseline assessment below.
                    </div>

                    {/* Vital Signs */}
                    <div style={{ background: '#f8fafc', padding: 20, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                      <label style={{ ...lbl, fontSize: '0.95rem', fontWeight: 600, color: '#1e293b', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Activity size={18} color="#3b82f6" /> Baseline Vital Signs (V/S)
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12 }}>
                        <div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>BP (mmHg)</span>
                          <input style={inp} placeholder="e.g. 120/80" value={vitals.bp || ''} onChange={e => setVitals({ ...vitals, bp: e.target.value })} disabled={sessionStatus === 'completed'} />
                        </div>
                        <div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>RR (breaths/min)</span>
                          <input style={inp} placeholder="e.g. 20" type="number" value={vitals.rr || ''} onChange={e => setVitals({ ...vitals, rr: e.target.value })} disabled={sessionStatus === 'completed'} />
                        </div>
                        <div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>WT (kg)</span>
                          <input style={inp} placeholder="e.g. 70" type="number" step="0.1" value={vitals.wt || ''} onChange={e => setVitals({ ...vitals, wt: e.target.value })} disabled={sessionStatus === 'completed'} />
                        </div>
                        <div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>PR (bpm)</span>
                          <input style={inp} placeholder="e.g. 80" type="number" value={vitals.pr || vitals.hr || ''} onChange={e => setVitals({ ...vitals, pr: e.target.value, hr: e.target.value })} disabled={sessionStatus === 'completed'} />
                        </div>
                        <div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>T (°C)</span>
                          <input style={inp} placeholder="e.g. 36.5" type="number" step="0.1" value={vitals.temp || ''} onChange={e => setVitals({ ...vitals, temp: e.target.value })} disabled={sessionStatus === 'completed'} />
                        </div>
                        <div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>HT (cm)</span>
                          <input style={inp} placeholder="e.g. 165" type="number" step="0.1" value={vitals.ht || ''} onChange={e => setVitals({ ...vitals, ht: e.target.value })} disabled={sessionStatus === 'completed'} />
                        </div>
                        <div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>O2 SAT (%)</span>
                          <input style={inp} placeholder="e.g. 98" type="number" value={vitals.o2_sat || ''} onChange={e => setVitals({ ...vitals, o2_sat: e.target.value })} disabled={sessionStatus === 'completed'} />
                        </div>
                      </div>
                    </div>

                    {/* Chief Complaint */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600 }}>Chief Complaint</label>
                      <input style={{ ...inp, padding: '12px 16px', fontSize: '1rem' }} placeholder="e.g. Acute chest pain, shortness of breath..." value={chiefComplaint} onChange={e => setChiefComplaint(e.target.value)} disabled={sessionStatus === 'completed'} />
                    </div>

                    {/* Initial / Admitting Diagnosis */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600 }}>Admitting Diagnosis <span style={{ color: '#ef4444' }}>*</span></label>
                      <input style={{ ...inp, padding: '12px 16px', fontSize: '1rem', border: '1px solid #3b82f6', background: 'var(--search-box-bg, rgba(59, 130, 246, 0.05))' }} value={admittingDiagnosis || diagnosis} onChange={e => { setAdmittingDiagnosis(e.target.value); setDiagnosis(e.target.value); }} placeholder="e.g. Acute Coronary Syndrome" disabled={sessionStatus === 'completed'} />
                    </div>

                    {/* Treatment Plan */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600 }}>Initial Treatment Plan</label>
                      <textarea style={{ ...inp, minHeight: 90 }} value={treatmentPlan} onChange={e => setTreatmentPlan(e.target.value)} placeholder="Initial medical and nursing directives..." disabled={sessionStatus === 'completed'} />
                    </div>

                    {/* Clinical Notes */}
                    <div>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600 }}>Clinical Directives & Doctor's Notes</label>
                      <textarea style={{ ...inp, minHeight: 80 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Nursing instructions, monitoring orders..." disabled={sessionStatus === 'completed'} />
                    </div>

                    {/* Date of Next Consultation */}
                    <div style={{ background: 'var(--search-box-bg, #f8fafc)', padding: '16px 20px', borderRadius: 10, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                      <label style={{ ...lbl, fontSize: '0.9rem', fontWeight: 600, color: 'var(--admin-text, #1e293b)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Clock size={16} color="#3b82f6" /> Date of Next Consultation / Next Ward Round
                      </label>
                      <p style={{ margin: '0 0 10px 0', fontSize: '0.82rem', color: 'var(--admin-text-muted, #64748b)' }}>
                        Set the date for your next ward consultation. The system will switch to the Inpatient Follow-up Form on that date.
                      </p>
                      <input type="date" style={{ ...inp, maxWidth: 300 }} min={new Date().toISOString().split('T')[0]} value={nextConsultationDate} onChange={e => setNextConsultationDate(e.target.value)} disabled={sessionStatus === 'completed'} />
                    </div>
                  </div>
                )}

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

                {/* NEXT STEPS BAR */}
                {sessionStatus === 'in_session' && !showPrescriptionForm && (
                  <div style={{ background: 'var(--search-box-bg, #f8fafc)', border: '1px solid var(--admin-card-border, #e2e8f0)', borderRadius: 8, padding: 24, marginTop: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <h4 style={{ margin: 0, color: 'var(--admin-text, #334155)' }}>
                        {isAdmitted ? 'Inpatient Consultation Actions' : 'Next Steps'}
                      </h4>
                    </div>

                    {!isAdmitted ? (
                      /* INITIAL ADMISSION ASSESSMENT BUTTONS */
                      <div style={{ display: 'flex', gap: 16 }}>
                        <button onClick={() => setActionDialog('admission')} style={{ ...actionBtn, background: '#3b82f6', color: '#fff', flex: 1, padding: '12px' }}>
                          <BedDouble size={16} /> Request Admission
                        </button>
                      </div>
                    ) : (
                      /* INPATIENT BUTTONS */
                      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                        <button onClick={() => completeInpatientConsultation(false)} style={{ ...actionBtn, background: '#10b981', color: '#fff', flex: 1, minWidth: 200, padding: '12px' }}>
                          <CheckCircle size={16} /> {nextConsultationDate ? 'Save Round & Schedule Next' : 'Save Inpatient Round'}
                        </button>
                        <button onClick={() => { setPendingSubmitAction('inpatient'); setShowPrescriptionForm(true); }} style={{ ...actionBtn, background: '#3b82f6', color: '#fff', flex: 1, minWidth: 200, padding: '12px' }}>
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
                        <button onClick={requestDischargeFromSession} style={{ ...actionBtn, background: '#f59e0b', color: '#fff', flex: 1, minWidth: 180, padding: '12px' }}>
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

        {actionDialog && (
          <div className="modal-overlay" onClick={() => setActionDialog(null)}>
            <div className="modal pmed-form-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h3>Prescription Handling</h3>
                  <p className="modal-subtitle">How would you like to handle the prescription for this patient?</p>
                </div>
                <button type="button" className="modal-close" onClick={() => setActionDialog(null)} aria-label="Close modal">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                </button>
              </div>
              <div className="modal-body">
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => handleActionSelection('prescribe')}
                    style={{ ...actionBtn, background: '#10b981', color: '#fff', flex: 1, minWidth: 180, padding: '13px 16px' }}
                  >
                    <Pill size={18} /> Prescribe Medication
                  </button>
                  <button
                    type="button"
                    onClick={() => handleActionSelection('handover')}
                    style={{ ...actionBtn, background: '#3b82f6', color: '#fff', flex: 1, minWidth: 180, padding: '13px 16px' }}
                  >
                    <Send size={18} /> Handover
                  </button>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setActionDialog(null)}>
                  Cancel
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
      </div>
    );
  }

  if (modal) return renderModalBody();

  return (
    <>
      <div className="id-card">
        {/* Tab Navigation & Search Toolbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--admin-card-border, #e2e8f0)', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 24 }}>
            <button
              style={{
                padding: '12px 4px',
                background: 'none',
                border: 'none',
                borderBottom: activeTab === 'queue' ? '2px solid var(--admin-accent, #3b82f6)' : '2px solid transparent',
                color: activeTab === 'queue' ? 'var(--admin-accent, #3b82f6)' : 'var(--admin-text-muted, #64748b)',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '0.95rem',
                outline: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8
              }}
              onClick={() => setActiveTab('queue')}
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
                background: activeTab === 'queue' ? 'rgba(56, 189, 248, 0.16)' : 'var(--search-box-bg, rgba(255, 255, 255, 0.08))',
                color: activeTab === 'queue' ? 'var(--admin-accent, #38bdf8)' : 'var(--admin-text-muted, #94a3b8)',
                border: `1px solid ${activeTab === 'queue' ? 'rgba(56, 189, 248, 0.35)' : 'var(--admin-card-border, rgba(255, 255, 255, 0.12))'}`
              }}>
                {counts.queue}
              </span>
            </button>
            <button
              style={{
                padding: '12px 4px',
                background: 'none',
                border: 'none',
                borderBottom: activeTab === 'completed' ? '2px solid var(--admin-accent, #3b82f6)' : '2px solid transparent',
                color: activeTab === 'completed' ? 'var(--admin-accent, #3b82f6)' : 'var(--admin-text-muted, #64748b)',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '0.95rem',
                outline: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8
              }}
              onClick={() => setActiveTab('completed')}
            >
              <span>Completed Sessions</span>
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
                background: activeTab === 'completed' ? 'rgba(56, 189, 248, 0.16)' : 'var(--search-box-bg, rgba(255, 255, 255, 0.08))',
                color: activeTab === 'completed' ? 'var(--admin-accent, #38bdf8)' : 'var(--admin-text-muted, #94a3b8)',
                border: `1px solid ${activeTab === 'completed' ? 'rgba(56, 189, 248, 0.35)' : 'var(--admin-card-border, rgba(255, 255, 255, 0.12))'}`
              }}>
                {counts.completed}
              </span>
            </button>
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
                return (
                  <tr key={a.id}>
                    <td><strong>{a.patient?.first_name} {a.patient?.last_name}</strong></td>
                    <td>
                      {isItemAdmitted ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span className={`badge ${isInitial ? 'inpatient' : 'active'}`}>
                            {isInitial ? 'Inpatient Initial' : 'Ward Round'}
                          </span>
                          {roomNum && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted, #64748b)', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <BedDouble size={12} color="#3b82f6" /> Room {roomNum}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="badge inpatient">
                          Inpatient Assessment
                        </span>
                      )}
                    </td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)' }}>
                      {new Date((a.consultation_status || a.status) === 'completed' || (a.consultation_status || a.status) === 'admitted' ? a.updated_at : a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td>
                      <span className={`badge ${
                        (a.consultation_status || a.status) === 'in_session'
                          ? 'warning'
                          : (a.consultation_status || a.status) === 'completed'
                          ? 'active'
                          : 'pending'
                      }`}>
                        {(a.consultation_status || a.status) === 'in_session' ? 'In Session' : (a.consultation_status || a.status) === 'completed' ? 'Completed' : 'Waiting'}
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
