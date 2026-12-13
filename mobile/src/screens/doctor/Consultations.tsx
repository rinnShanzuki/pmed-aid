import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,

  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useOrientation } from '../../hooks/useOrientation';
import ScreenTemplate from '../../components/ScreenTemplate';
import api from '../../services/api';
import { useSocket } from '../../contexts/SocketContext';
import { matchIcdCode } from '../../utils/icdRvuCatalog';

interface Consultation {
  id: number;
  patient_id: number;
  patient?: { first_name: string; last_name: string };
  room?: { room_number: string; room_type?: string };
  status?: string;
  consultation_status?: string;
  created_at?: string;
  updated_at?: string;
  admission_date?: string;
  doctor_notes?: string;
  diagnosis?: string;
  chief_complaint?: string;
  hpi?: string;
  symptoms?: string;
  findings?: string;
  vital_signs?: {
    bp?: string;
    rr?: string;
    wt?: string;
    pr?: string;
    hr?: string;
    temp?: string;
    ht?: string;
    o2_sat?: string;
  };
  assessment?: string;
  follow_up_date?: string;
  notes?: string;
  admission_id?: number;
  consultation_type?: 'opd' | 'inpatient_initial' | 'inpatient_followup';
  admitting_diagnosis?: string;
  treatment_plan?: string;
  progress_notes?: string;
  next_consultation_date?: string;
  referring_doctor_id?: number;
  referringDoctor?: { first_name: string; last_name: string; department?: string };
  admission?: {
    id: number;
    diagnosis?: string;
    treatment_plan?: string;
    progress_notes?: string;
    admission_date?: string;
    room?: { room_number: string; room_type?: string };
    doctor?: { first_name: string; last_name: string; department?: string };
  };
  prior_opd_consultation?: {
    id: number;
    diagnosis?: string;
    chief_complaint?: string;
    vital_signs?: any;
    doctor_notes?: string;
    created_at?: string;
    doctor?: { first_name: string; last_name: string; department?: string };
  };
}

export default function Consultations() {
  const { on, off } = useSocket();
  const { width, height, isLandscape } = useOrientation();
  const isTablet = width >= 768;

  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [medications, setMedications] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'queue' | 'upcoming'>('queue');

  // Modal
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<Consultation | null>(null);

  // Clinical fields
  const [notes, setNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [admittingDiagnosis, setAdmittingDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [progressNotes, setProgressNotes] = useState('');
  const [nextConsultationDate, setNextConsultationDate] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [historyPhysicalExam, setHistoryPhysicalExam] = useState('');
  const [reviewOfSystem, setReviewOfSystem] = useState('');
  const [doctorOrders, setDoctorOrders] = useState('');
  const [icdCode, setIcdCode] = useState('');
  const [conditionAtDischarge, setConditionAtDischarge] = useState('Improved');
  const [dischargeDisposition, setDischargeDisposition] = useState('Discharged');
  const [vitals, setVitals] = useState({
    bp: '',
    rr: '',
    wt: '',
    pr: '',
    hr: '',
    temp: '',
    ht: '',
    o2_sat: '',
  });
  const [sessionStatus, setSessionStatus] = useState('not_started');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  // Prescription
  const [prescriptionItems, setPrescriptionItems] = useState<any[]>([]);
  const [newMedication, setNewMedication] = useState({
    medication_name: '',
    dosage: '',
    dosage_unit: 'mg',
    frequency: 1,
    frequency_unit: 'daily',
    duration: '',
    route: 'oral',
    instructions: '',
    start_time: '',
    interval_hours: '',
  });
  const [showPrescriptionForm, setShowPrescriptionForm] = useState(false);

  // Handover dialog
  const [actionDialog, setActionDialog] = useState<'outpatient' | 'admission' | 'session' | 'inpatient' | null>(null);
  const [pendingSubmitAction, setPendingSubmitAction] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  useEffect(() => {
    fetchMedications();
    fetchData();
    
    // Set up real-time listeners
    on('consultation:created', (data) => {
      setConsultations((prev) => [data.consultation, ...prev]);
    });

    on('consultation:updated', (data) => {
      setConsultations((prev) =>
        prev.map((c) => (c.id === data.consultation.id ? data.consultation : c))
      );
    });

    on('consultation:admission_requested', (data) => {
      setConsultations((prev) =>
        prev.map((c) => (c.id === data.consultation.id ? data.consultation : c))
      );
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
    } catch (err) {
      console.error(err);
    }
  }

  async function fetchData() {
    setLoading(true);
    try {
      const statusParam =
        activeTab === 'queue' ? 'waiting,in_session' : 'scheduled';
      const { data } = await api.get('/consultations', {
        params: { status: statusParam },
      });
      let rows: Consultation[] = data.data || [];
      if (activeTab === 'upcoming') {
        const todayStr = new Date().toISOString().split('T')[0];
        rows = rows.filter((c) => {
          const dt = c.next_consultation_date || c.created_at;
          return dt ? new Date(dt).toISOString().split('T')[0] === todayStr : false;
        });
      }
      setConsultations(rows);
    } catch (err) {
      console.error(err);
      setError('Failed to load records.');
    } finally {
      setLoading(false);
    }
  }

  // --- OPEN SESSION ---
  async function openConsultationSession(consultation: Consultation) {
    setSelectedRecord(consultation);
    setNotes(consultation.doctor_notes || '');
    setDiagnosis(consultation.diagnosis || consultation.admitting_diagnosis || '');
    setAdmittingDiagnosis(
      consultation.admitting_diagnosis ||
      consultation.admission?.diagnosis ||
      consultation.prior_opd_consultation?.diagnosis ||
      consultation.diagnosis ||
      ''
    );
    setTreatmentPlan(consultation.treatment_plan || consultation.admission?.treatment_plan || '');
    setProgressNotes(consultation.progress_notes || consultation.admission?.progress_notes || '');
    setNextConsultationDate(consultation.next_consultation_date ? new Date(consultation.next_consultation_date).toISOString().split('T')[0] : '');
    setChiefComplaint(consultation.chief_complaint || '');
    const cAny = consultation as any;
    setHistoryPhysicalExam(cAny.history_physical_exam || '');
    setReviewOfSystem(cAny.review_of_system || '');
    setDoctorOrders(cAny.doctor_orders || '');
    const dx = cAny.admitting_diagnosis || cAny.diagnosis || '';
    setIcdCode(cAny.icd_code || matchIcdCode(dx)?.code || '');
    const v = consultation.vital_signs || {};
    setVitals({
      bp: v.bp || '',
      rr: v.rr || '',
      wt: v.wt || '',
      pr: v.pr || v.hr || '',
      hr: v.hr || v.pr || '',
      temp: v.temp || '',
      ht: v.ht || '',
      o2_sat: v.o2_sat || '',
    });
    setPrescriptionItems([]);
    setNewMedication({
      medication_name: '',
      dosage: '',
      dosage_unit: 'mg',
      frequency: 1,
      frequency_unit: 'daily',
      duration: '',
      route: 'oral',
      instructions: '',
      start_time: '',
      interval_hours: '',
    });
    setError('');
    setSuccess('');
    setShowPrescriptionForm(false);
    setActionDialog(null);
    setPendingSubmitAction(null);
    setModalVisible(true);

    if (
      consultation.status === 'waiting' ||
      consultation.status === 'not_started' ||
      !consultation.status
    ) {
      setSessionStatus('in_session');
      try {
        await api.put(`/consultations/${consultation.id}`, {
          status: 'in_session',
        });
        fetchData();
      } catch (err) {
        console.error('Failed to start session', err);
      }
    } else {
      setSessionStatus(consultation.status);
    }
  }

  // --- MEDICATION INPUT LOGIC ---
  function handleMedicationChange(field: string, value: any) {
    const updates: any = { [field]: value };
    if (field === 'frequency' || field === 'frequency_unit') {
      const freq = field === 'frequency' ? value : newMedication.frequency;
      const unit =
        field === 'frequency_unit' ? value : newMedication.frequency_unit;
      if (unit === 'hourly') updates.interval_hours = '';
      else if (unit === 'daily' && freq > 0)
        updates.interval_hours = (24 / freq).toString();
      else updates.interval_hours = '';
    }
    setNewMedication({ ...newMedication, ...updates });
  }

  async function startSession() {
    setError('');
    try {
      await api.put(`/consultations/${selectedRecord!.id}`, {
        status: 'in_session',
      });
      setSessionStatus('in_session');
      setSuccess('Session started.');
      setTimeout(() => setSuccess(''), 2000);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to start session.');
    }
  }

  function addPrescriptionItem() {
    if (!newMedication.medication_name.trim() || !newMedication.dosage.trim()) {
      setError('Please fill in medication name and dosage.');
      return;
    }
    const val = newMedication.dosage.trim();
    const unit = newMedication.dosage_unit;
    const formattedDosage =
      unit &&
      unit !== 'custom' &&
      !new RegExp(`\\b${unit}\\b`, 'i').test(val)
        ? `${val} ${unit}`
        : val;

    setPrescriptionItems([
      ...prescriptionItems,
      {
        ...newMedication,
        dosage: formattedDosage,
        id: Date.now(),
      },
    ]);
    setNewMedication({
      medication_name: '',
      dosage: '',
      dosage_unit: 'mg',
      frequency: 1,
      frequency_unit: 'daily',
      duration: '',
      route: 'oral',
      instructions: '',
      start_time: '',
      interval_hours: '',
    });
    setError('');
  }

  function removePrescriptionItem(id: number) {
    setPrescriptionItems(prescriptionItems.filter((item) => item.id !== id));
  }

  // --- FLOW ACTIONS ---
  async function completeOutpatientConsultation(handover = false) {
    if (!diagnosis.trim()) {
      setError('Please enter diagnosis.');
      return;
    }
    setError('');
    try {
      if (prescriptionItems.length > 0 && !handover) {
        await api.post('/prescriptions', {
          consultation_id: selectedRecord!.id,
          patient_id: selectedRecord!.patient_id,
          type: 'outpatient',
          notes: notes || 'Outpatient prescription',
          items: prescriptionItems.map(({ id, ...item }) => item),
        });
      }
      await api.post(
        `/consultations/${selectedRecord!.id}/complete-outpatient`,
        {
          diagnosis,
          doctor_notes: notes || '',
          chief_complaint: chiefComplaint,
          vital_signs: vitals,
          handover,
        }
      );
      setSuccess('Outpatient session completed successfully.');
      closeModal();
      setTimeout(() => {
        setSuccess('');
        fetchData();
      }, 2000);
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to complete outpatient session.'
      );
    }
  }

  async function requestAdmissionConsultation(handover = false) {
    if (!diagnosis.trim()) {
      setError('Please enter diagnosis.');
      return;
    }
    setError('');
    try {
      if (prescriptionItems.length > 0 && !handover) {
        await api.post('/prescriptions', {
          consultation_id: selectedRecord!.id,
          patient_id: selectedRecord!.patient_id,
          type: 'in_hospital',
          notes: notes || 'Admission prescription',
          items: prescriptionItems.map(({ id, ...item }) => item),
        });
      }
      await api.post(
        `/consultations/${selectedRecord!.id}/request-admission`,
        {
          diagnosis,
          doctor_notes: notes || '',
          chief_complaint: chiefComplaint,
          vital_signs: vitals,
          handover,
        }
      );
      setSuccess('Admission requested successfully.');
      closeModal();
      setTimeout(() => {
        setSuccess('');
        fetchData();
      }, 2000);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to request admission.');
    }
  }

  async function completeInpatientConsultation(handover = false) {
    if (!admittingDiagnosis.trim() && !diagnosis.trim()) {
      setError('Please provide an Admitting / Clinical Diagnosis.');
      return;
    }
    setError('');
    try {
      if (prescriptionItems.length > 0 && !handover) {
        await api.post('/prescriptions', {
          consultation_id: selectedRecord!.id,
          patient_id: selectedRecord!.patient_id,
          type: 'in_hospital',
          notes: notes || 'Inpatient prescription',
          items: prescriptionItems.map(({ id, ...item }) => item)
        });
      }
      await api.post(`/consultations/${selectedRecord!.id}/complete-inpatient`, {
        diagnosis: admittingDiagnosis || diagnosis,
        admitting_diagnosis: admittingDiagnosis || diagnosis,
        progress_notes: progressNotes,
        treatment_plan: treatmentPlan,
        doctor_notes: notes || '',
        history_physical_exam: historyPhysicalExam,
        review_of_system: reviewOfSystem,
        doctor_orders: doctorOrders,
        icd_code: icdCode || matchIcdCode(admittingDiagnosis || diagnosis)?.code || null,
        next_consultation_date: nextConsultationDate || null,
        vital_signs: vitals,
        chief_complaint: chiefComplaint,
        handover
      });
      setSuccess('Inpatient round recorded successfully.');
      closeModal();
      setTimeout(() => {
        setSuccess('');
        fetchData();
      }, 1500);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to complete inpatient round.');
    }
  }

  async function requestDischargeFromSession() {
    Alert.alert(
      "Confirm Discharge Request",
      "Are you sure you want to request discharge for this patient?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Request Discharge",
          onPress: async () => {
            try {
              if (admittingDiagnosis || progressNotes) {
                await api.put(`/consultations/${selectedRecord!.id}`, {
                  admitting_diagnosis: admittingDiagnosis,
                  progress_notes: progressNotes,
                  treatment_plan: treatmentPlan
                });
              }
              const admissionId = selectedRecord!.admission_id || selectedRecord!.admission?.id;
              if (admissionId) {
                const finalDx = admittingDiagnosis || diagnosis || '';
                await api.post(`/admissions/${admissionId}/request-discharge`, {
                  discharge_notes: progressNotes || notes || 'Doctor requested discharge via rounds',
                  condition_at_discharge: conditionAtDischarge,
                  discharge_disposition: dischargeDisposition,
                  final_diagnosis: finalDx,
                  icd_code: icdCode || matchIcdCode(finalDx)?.code || null,
                });
              }
              await api.put(`/consultations/${selectedRecord!.id}`, { status: 'completed' });
              setSuccess('Discharge requested and session closed.');
              closeModal();
              setTimeout(() => {
                setSuccess('');
                fetchData();
              }, 1500);
            } catch (err: any) {
              setError(err.response?.data?.message || 'Failed to request discharge.');
            }
          }
        }
      ]
    );
  }

  const handleActionSelection = async (
    choice: 'prescribe' | 'handover'
  ) => {
    const type = actionDialog;
    setActionDialog(null);

    if (choice === 'prescribe') {
      setPendingSubmitAction(type);
      setShowPrescriptionForm(true);
    } else if (choice === 'handover') {
      if (type === 'outpatient' || type === 'session') {
        await completeOutpatientConsultation(true);
      } else if (type === 'admission') {
        await requestAdmissionConsultation(true);
      } else if (type === 'inpatient') {
        await completeInpatientConsultation(true);
      }
    }
  };

  function closeModal() {
    setModalVisible(false);
    setTimeout(() => {
      setSelectedRecord(null);
      setShowPrescriptionForm(false);
      setPrescriptionItems([]);
      setAdmittingDiagnosis('');
      setTreatmentPlan('');
      setProgressNotes('');
      setNextConsultationDate('');
      setError('');
      setSuccess('');
    }, 200);
  }

  // --- FILTER ---
  const filtered = consultations.filter((item) => {
    if (!search) return true;
    const name = `${item.patient?.first_name} ${item.patient?.last_name}`.toLowerCase();
    return name.includes(search.toLowerCase());
  });

  // ============================================================
  // MODAL CONTENT
  // ============================================================
  function renderVitalsInputs() {
    return (
      <>
        <Text style={styles.label}>Vital Signs (V/S)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <View style={{ flexBasis: '48%', flexGrow: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 }}>BP (mmHg)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 150/100"
              value={vitals.bp}
              onChangeText={(val) => {
                let v = val;
                if (v.length === 3 && /^\d{3}$/.test(v) && (vitals.bp || '').length < 3) {
                  v += '/';
                }
                setVitals({ ...vitals, bp: v });
              }}
              editable={sessionStatus !== 'completed'}
            />
          </View>
          <View style={{ flexBasis: '48%', flexGrow: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 }}>RR (breaths/min)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 20"
              keyboardType="numeric"
              value={vitals.rr}
              onChangeText={(v) => setVitals({ ...vitals, rr: v })}
              editable={sessionStatus !== 'completed'}
            />
          </View>
          <View style={{ flexBasis: '48%', flexGrow: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 }}>WT (kg)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 71"
              keyboardType="numeric"
              value={vitals.wt}
              onChangeText={(v) => setVitals({ ...vitals, wt: v })}
              editable={sessionStatus !== 'completed'}
            />
          </View>
          <View style={{ flexBasis: '48%', flexGrow: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 }}>PR (bpm)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 80"
              keyboardType="numeric"
              value={vitals.pr || vitals.hr}
              onChangeText={(v) => setVitals({ ...vitals, pr: v, hr: v })}
              editable={sessionStatus !== 'completed'}
            />
          </View>
          <View style={{ flexBasis: '48%', flexGrow: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 }}>T (°C)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 36"
              keyboardType="numeric"
              value={vitals.temp}
              onChangeText={(v) => setVitals({ ...vitals, temp: v })}
              editable={sessionStatus !== 'completed'}
            />
          </View>
          <View style={{ flexBasis: '48%', flexGrow: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 }}>HT (cm)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 158"
              keyboardType="numeric"
              value={vitals.ht}
              onChangeText={(v) => setVitals({ ...vitals, ht: v })}
              editable={sessionStatus !== 'completed'}
            />
          </View>
          <View style={{ flexBasis: '48%', flexGrow: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 }}>O2 SAT (%)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 98"
              keyboardType="numeric"
              value={vitals.o2_sat}
              onChangeText={(v) => setVitals({ ...vitals, o2_sat: v })}
              editable={sessionStatus !== 'completed'}
            />
          </View>
        </View>
      </>
    );
  }

  function renderConsultationModal() {
    if (!selectedRecord) return null;

    const isAdmitted = Boolean(selectedRecord.admission_id || selectedRecord.admission || selectedRecord.consultation_type?.startsWith('inpatient'));
    const isDirectAdmissionInitial = selectedRecord.consultation_type === 'inpatient_initial';
    const isInpatientWardFollowup = isAdmitted && !isDirectAdmissionInitial;
    const priorOpd = selectedRecord.prior_opd_consultation;
    const roomInfo = selectedRecord.room || selectedRecord.admission?.room;

    return (
      <Modal
        visible={modalVisible}
        animationType="slide"
        onRequestClose={closeModal}
        presentationStyle="pageSheet"
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Back button */}
            <TouchableOpacity
              onPress={closeModal}
              style={styles.backButton}
            >
              <Text style={styles.backText}>← Back to Dashboard</Text>
            </TouchableOpacity>

            {success ? (
              <View style={styles.successBanner}>
                <Text style={styles.successText}>{success}</Text>
              </View>
            ) : null}
            {error ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>⚠ {error}</Text>
              </View>
            ) : null}

            {/* Patient header card */}
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalPatientName}>
                    👤 {selectedRecord.patient?.first_name}{' '}
                    {selectedRecord.patient?.last_name}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6, marginVertical: 4, flexWrap: 'wrap' }}>
                    {isDirectAdmissionInitial && (
                      <View style={{ backgroundColor: '#eff6ff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#1d4ed8' }}>DIRECT INPATIENT INTAKE</Text>
                      </View>
                    )}
                    {isInpatientWardFollowup && (
                      <View style={{ backgroundColor: '#ecfdf5', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#047857' }}>INPATIENT WARD ROUND</Text>
                      </View>
                    )}
                    {!isAdmitted && (
                      <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#475569' }}>OPD CONSULTATION</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.modalMeta}>
                    Created:{' '}
                    {new Date(
                      selectedRecord.created_at ||
                        selectedRecord.admission_date ||
                        ''
                    ).toLocaleDateString()}
                  </Text>
                  {roomInfo?.room_number ? (
                    <Text style={[styles.modalMeta, { color: '#0284c7', fontWeight: '600' }]}>
                      🛏 Room: {roomInfo.room_number} {roomInfo.room_type ? `(${roomInfo.room_type})` : ''}
                    </Text>
                  ) : null}
                </View>

                <View
                  style={[
                    styles.statusPill,
                    sessionStatus === 'in_session' && styles.statusPillActive,
                    sessionStatus === 'completed' &&
                      styles.statusPillCompleted,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      sessionStatus === 'in_session' &&
                        styles.statusPillTextActive,
                      sessionStatus === 'completed' &&
                        styles.statusPillTextCompleted,
                    ]}
                  >
                    {sessionStatus.replace('_', ' ').toUpperCase()}
                  </Text>
                </View>
              </View>

              {sessionStatus === 'not_started' && (
                <TouchableOpacity
                  onPress={startSession}
                  style={[styles.primaryBtn, { marginTop: 12 }]}
                >
                  <Text style={styles.primaryBtnText}>Start Session</Text>
                </TouchableOpacity>
              )}
            </View>

            {sessionStatus !== 'not_started' ? (
              <>
                {/* TRANSFERRED RECORD CARD FROM OPD (For Inpatient Followup) */}
                {isInpatientWardFollowup && priorOpd && (
                  <View style={[styles.modalCard, { backgroundColor: '#f0f9ff', borderColor: '#bae6fd', borderWidth: 1 }]}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369a1', textTransform: 'uppercase', marginBottom: 4 }}>
                      📋 Transferred Record from OPD
                    </Text>
                    <Text style={{ fontSize: 12, color: '#334155', marginBottom: 2 }}>
                      Doctor: <Text style={{ fontWeight: '700' }}>Dr. {priorOpd.doctor?.first_name} {priorOpd.doctor?.last_name}</Text> ({priorOpd.doctor?.department || 'OPD'})
                    </Text>
                    <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>
                      Date: {new Date(priorOpd.created_at || '').toLocaleDateString()}
                    </Text>
                    <View style={{ borderTopWidth: 1, borderTopColor: '#e0f2fe', paddingTop: 6, gap: 4 }}>
                      <Text style={{ fontSize: 12, color: '#475569' }}>
                        Chief Complaint: <Text style={{ fontWeight: '600', color: '#0f172a' }}>{priorOpd.chief_complaint || '—'}</Text>
                      </Text>
                      <Text style={{ fontSize: 12, color: '#475569' }}>
                        OPD Diagnosis: <Text style={{ fontWeight: '600', color: '#0284c7' }}>{priorOpd.diagnosis || '—'}</Text>
                      </Text>
                      {priorOpd.vital_signs && (
                        <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          Baseline V/S: {[
                            priorOpd.vital_signs.bp && `BP: ${priorOpd.vital_signs.bp}`,
                            priorOpd.vital_signs.pr && `PR: ${priorOpd.vital_signs.pr}bpm`,
                            priorOpd.vital_signs.temp && `T: ${priorOpd.vital_signs.temp}°C`,
                            priorOpd.vital_signs.rr && `RR: ${priorOpd.vital_signs.rr}`,
                            priorOpd.vital_signs.wt && `WT: ${priorOpd.vital_signs.wt}kg`
                          ].filter(Boolean).join(' | ')}
                        </Text>
                      )}
                    </View>
                  </View>
                )}

                {/* CASE 1: INPATIENT WARD FOLLOW-UP / ROUNDS */}
                {isInpatientWardFollowup && (
                  <View style={styles.modalCard}>
                    <Text style={styles.sectionTitle}>🏥 Ward Round Evaluation</Text>

                    {/* Admitting Diagnosis */}
                    <Text style={styles.label}>Admitting Diagnosis *</Text>
                    <TextInput
                      style={[styles.input, { borderColor: '#3b82f6', backgroundColor: '#eff6ff' }]}
                      value={admittingDiagnosis}
                      onChangeText={(v) => {
                        setAdmittingDiagnosis(v);
                        const matched = matchIcdCode(v);
                        if (matched && !icdCode) setIcdCode(matched.code);
                      }}
                      editable={sessionStatus !== 'completed'}
                      placeholder="e.g. Acute Appendicitis with localized peritonitis"
                    />

                    {/* ICD-10 Code */}
                    <Text style={styles.label}>ICD-10 Code (Auto-suggested)</Text>
                    <TextInput
                      style={styles.input}
                      value={icdCode}
                      onChangeText={setIcdCode}
                      editable={sessionStatus !== 'completed'}
                      placeholder="e.g. I10, J18.9, K35.8"
                    />

                    {/* Step 1: History & Physical Exam */}
                    <Text style={styles.label}>1. History & Physical Examination (H&PE)</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                      value={historyPhysicalExam}
                      onChangeText={setHistoryPhysicalExam}
                      multiline
                      numberOfLines={3}
                      editable={sessionStatus !== 'completed'}
                      placeholder="Pertinent HPI, physical exam findings..."
                    />

                    {/* Step 2: Review of Systems */}
                    <Text style={styles.label}>2. Review of Systems (ROS)</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                      value={reviewOfSystem}
                      onChangeText={setReviewOfSystem}
                      multiline
                      numberOfLines={2}
                      editable={sessionStatus !== 'completed'}
                      placeholder="HEENT, cardiopulmonary, GI, GU, neuro..."
                    />

                    {/* Step 3: Doctor Orders */}
                    <Text style={styles.label}>3. Doctor Orders (Diet, IVF, Labs, Meds)</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                      value={doctorOrders}
                      onChangeText={setDoctorOrders}
                      multiline
                      numberOfLines={3}
                      editable={sessionStatus !== 'completed'}
                      placeholder="Diet, IV fluids, lab/imaging requests, monitoring..."
                    />

                    {/* Daily Progress Notes */}
                    <Text style={styles.label}>Daily Progress Notes (Ward Round Findings)</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
                      value={progressNotes}
                      onChangeText={setProgressNotes}
                      multiline
                      numberOfLines={4}
                      editable={sessionStatus !== 'completed'}
                      placeholder="Subjective complaints, objective round findings, patient clinical progression..."
                    />

                    {/* Treatment Plan */}
                    <Text style={styles.label}>Inpatient Treatment Plan</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                      value={treatmentPlan}
                      onChangeText={setTreatmentPlan}
                      multiline
                      numberOfLines={3}
                      editable={sessionStatus !== 'completed'}
                      placeholder="Diagnostic workups, medications, therapeutic orders, planned procedures..."
                    />

                    {/* Doctor Notes / Directives */}
                    <Text style={styles.label}>Clinical Directives / Ward Orders</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                      value={notes}
                      onChangeText={setNotes}
                      multiline
                      numberOfLines={3}
                      editable={sessionStatus !== 'completed'}
                      placeholder="Nursing directives, diet instructions, fluid monitoring..."
                    />

                    {/* Date of Next Consultation */}
                    <Text style={styles.label}>Date of Next Ward Consultation (Round)</Text>
                    <TextInput
                      style={styles.input}
                      value={nextConsultationDate}
                      onChangeText={setNextConsultationDate}
                      editable={sessionStatus !== 'completed'}
                      placeholder="YYYY-MM-DD (e.g. 2026-11-26)"
                    />
                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      Setting this date will automatically schedule the patient's next inpatient round.
                    </Text>
                  </View>
                )}

                {/* CASE 2: DIRECT ADMISSION INITIAL INTAKE */}
                {isDirectAdmissionInitial && (
                  <View style={styles.modalCard}>
                    <View style={{ backgroundColor: '#eff6ff', padding: 10, borderRadius: 8, marginBottom: 14 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#1e40af' }}>
                        Direct Inpatient Intake Session
                      </Text>
                      <Text style={{ fontSize: 11, color: '#3b82f6' }}>
                        Patient was admitted directly to room without prior OPD check-up. Record initial assessment below.
                      </Text>
                    </View>

                    {/* Vital signs */}
                    {renderVitalsInputs()}

                    {/* Chief Complaint */}
                    <Text style={styles.label}>Chief Complaint</Text>
                    <TextInput
                      style={styles.input}
                      value={chiefComplaint}
                      onChangeText={setChiefComplaint}
                      editable={sessionStatus !== 'completed'}
                      placeholder="e.g. High fever and abdominal pain"
                    />

                    {/* Initial / Admitting Diagnosis */}
                    <Text style={styles.label}>Initial / Admitting Diagnosis *</Text>
                    <TextInput
                      style={[styles.input, { borderColor: '#3b82f6', backgroundColor: '#eff6ff' }]}
                      value={admittingDiagnosis || diagnosis}
                      onChangeText={(v) => { setAdmittingDiagnosis(v); setDiagnosis(v); }}
                      editable={sessionStatus !== 'completed'}
                      placeholder="Initial clinical diagnosis upon admission"
                    />

                    {/* Clinical Directives */}
                    <Text style={styles.label}>Clinical Directives / Orders</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                      value={notes}
                      onChangeText={setNotes}
                      multiline
                      numberOfLines={3}
                      editable={sessionStatus !== 'completed'}
                      placeholder="Initial admission orders..."
                    />

                    {/* Next Consultation Date */}
                    <Text style={styles.label}>Date of Next Consultation (Round)</Text>
                    <TextInput
                      style={styles.input}
                      value={nextConsultationDate}
                      onChangeText={setNextConsultationDate}
                      editable={sessionStatus !== 'completed'}
                      placeholder="YYYY-MM-DD"
                    />
                  </View>
                )}

                {/* CASE 3: OPD CONSULTATION */}
                {!isAdmitted && (
                  <View style={styles.modalCard}>
                    <Text style={styles.sectionTitle}>
                      📄 Outpatient Clinical Evaluation
                    </Text>

                    {/* Triage notes */}
                    {selectedRecord.notes ? (
                      <View style={styles.triageBox}>
                        <Text style={styles.triageLabel}>
                          Triage / Initial Notes
                        </Text>
                        <Text style={styles.triageText}>
                          {selectedRecord.notes}
                        </Text>
                      </View>
                    ) : null}

                    {/* 1. Vital Signs */}
                    {renderVitalsInputs()}

                    {/* 2. Chief Complaint */}
                    <Text style={styles.label}>Chief Complaint</Text>
                    <TextInput
                      style={styles.input}
                      value={chiefComplaint}
                      onChangeText={setChiefComplaint}
                      editable={sessionStatus !== 'completed'}
                      placeholder="e.g. Headache"
                    />

                    {/* 3. Primary Diagnosis */}
                    <Text style={styles.label}>Primary Diagnosis *</Text>
                    <TextInput
                      style={[styles.input, { borderColor: '#3b82f6', backgroundColor: '#eff6ff' }]}
                      value={diagnosis}
                      onChangeText={setDiagnosis}
                      editable={sessionStatus !== 'completed'}
                      placeholder="e.g. Hypertension Stage 2"
                    />

                    {/* Clinical Notes */}
                    <Text style={styles.label}>Doctor Notes</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                      value={notes}
                      onChangeText={setNotes}
                      multiline
                      numberOfLines={3}
                      editable={sessionStatus !== 'completed'}
                      placeholder="Additional clinical observations..."
                    />
                  </View>
                )}

                {/* Next steps */}
                {sessionStatus === 'in_session' && !showPrescriptionForm && (
                  <View style={styles.modalCard}>
                    <Text style={styles.sectionTitle}>
                      {isAdmitted ? 'Inpatient Consultation Actions' : 'Next Steps'}
                    </Text>

                    {!isAdmitted ? (
                      <>
                        <TouchableOpacity
                          style={[styles.primaryBtn, styles.greenBtn]}
                          onPress={() => setActionDialog('outpatient')}
                        >
                          <Text style={styles.primaryBtnText}>
                            💊 Complete & Prescribe
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.primaryBtn, styles.blueBtn]}
                          onPress={() => setActionDialog('admission')}
                        >
                          <Text style={styles.primaryBtnText}>
                            🛏 Request Admission
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.primaryBtn, styles.amberBtn]}
                          onPress={() => completeOutpatientConsultation(false)}
                        >
                          <Text style={styles.primaryBtnText}>
                            ✓ Complete Session
                          </Text>
                        </TouchableOpacity>
                      </>
                    ) : (
                      <>
                        <TouchableOpacity
                          style={[styles.primaryBtn, styles.greenBtn]}
                          onPress={() => completeInpatientConsultation(false)}
                        >
                          <Text style={styles.primaryBtnText}>
                            ✓ {nextConsultationDate ? 'Save Round & Schedule Next' : 'Save Inpatient Round'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.primaryBtn, styles.blueBtn]}
                          onPress={() => {
                            setPendingSubmitAction('inpatient');
                            setShowPrescriptionForm(true);
                          }}
                        >
                          <Text style={styles.primaryBtnText}>
                            💊 Prescribe In-Hospital Meds
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.primaryBtn, { backgroundColor: '#8b5cf6' }]}
                          onPress={() => completeInpatientConsultation(true)}
                        >
                          <Text style={styles.primaryBtnText}>
                            📤 Handover Orders
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.primaryBtn, styles.amberBtn]}
                          onPress={requestDischargeFromSession}
                        >
                          <Text style={styles.primaryBtnText}>
                            🚪 Request Discharge
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                )}

                {/* Prescription Form */}
                {sessionStatus === 'in_session' &&
                  showPrescriptionForm &&
                  renderPrescriptionForm()}
              </>
            ) : (
              <View style={styles.modalCard}>
                <Text style={styles.emptyText}>
                  Start the session to begin clinical evaluation.
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Action dialog */}
          {actionDialog ? (
            <View style={styles.dialogOverlay}>
              <View style={styles.dialogBox}>
                <Text style={styles.dialogTitle}>Prescription Handling</Text>
                <Text style={styles.dialogText}>
                  How would you like to handle the prescription for this
                  patient?
                </Text>

                <TouchableOpacity
                  style={[styles.primaryBtn, styles.greenBtn]}
                  onPress={() => handleActionSelection('prescribe')}
                >
                  <Text style={styles.primaryBtnText}>
                    💊 Prescribe Medication
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.primaryBtn, styles.blueBtn]}
                  onPress={() => handleActionSelection('handover')}
                >
                  <Text style={styles.primaryBtnText}>📤 Handover</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setActionDialog(null)}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    );
  }

  // ============================================================
  // PRESCRIPTION FORM
  // ============================================================
  function renderPrescriptionForm() {
    return (
      <View style={styles.modalCard}>
        <View style={styles.prescriptionHeader}>
          <Text style={styles.sectionTitle}>💊 Electronic Prescription</Text>
          <TouchableOpacity onPress={() => setShowPrescriptionForm(false)}>
            <Text style={styles.closeFormText}>Close Form</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.prescriptionBody}>
          <Text style={styles.label}>Medication *</Text>
          <TextInput
            style={styles.input}
            value={newMedication.medication_name}
            onChangeText={(v) =>
              setNewMedication({ ...newMedication, medication_name: v })
            }
            placeholder="e.g. Paracetamol"
          />

          <Text style={styles.label}>Dosage *</Text>
          <View style={styles.dosageRow}>
            <TextInput
              style={[styles.input, { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0 }]}
              value={newMedication.dosage}
              onChangeText={(v) =>
                setNewMedication({ ...newMedication, dosage: v })
              }
              placeholder="e.g. 500"
              keyboardType="numeric"
            />
            <View style={styles.unitSelect}>
              <Text style={styles.unitSelectText}>
                {newMedication.dosage_unit}
              </Text>
            </View>
          </View>

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Frequency</Text>
              <TextInput
                style={styles.input}
                value={String(newMedication.frequency)}
                onChangeText={(v) => handleMedicationChange('frequency', v)}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Freq Unit</Text>
              <TextInput
                style={styles.input}
                value={newMedication.frequency_unit}
                onChangeText={(v) =>
                  handleMedicationChange('frequency_unit', v)
                }
              />
            </View>
          </View>

          <Text style={styles.label}>Duration</Text>
          <TextInput
            style={styles.input}
            value={newMedication.duration}
            onChangeText={(v) => handleMedicationChange('duration', v)}
            placeholder="e.g. 7 Days"
          />

          <Text style={styles.label}>Route</Text>
          <TextInput
            style={styles.input}
            value={newMedication.route}
            onChangeText={(v) => handleMedicationChange('route', v)}
          />

          <Text style={styles.label}>Start Time</Text>
          <TextInput
            style={styles.input}
            value={newMedication.start_time}
            onChangeText={(v) => handleMedicationChange('start_time', v)}
            placeholder="HH:MM"
          />

          <Text style={styles.label}>Interval (hrs)</Text>
          <TextInput
            style={styles.input}
            value={newMedication.interval_hours}
            onChangeText={(v) => handleMedicationChange('interval_hours', v)}
            keyboardType="numeric"
            placeholder="e.g. 8"
          />

          <Text style={styles.label}>Instructions</Text>
          <TextInput
            style={styles.input}
            value={newMedication.instructions}
            onChangeText={(v) => handleMedicationChange('instructions', v)}
            placeholder="Take after meals"
          />

          <TouchableOpacity
            style={[styles.primaryBtn, styles.greenBtn, { marginTop: 12 }]}
            onPress={addPrescriptionItem}
          >
            <Text style={styles.primaryBtnText}>+ Add to Prescription List</Text>
          </TouchableOpacity>

          {prescriptionItems.length > 0 && (
            <View style={{ marginTop: 20 }}>
              <Text style={styles.prescriptionListTitle}>
                Prescribed Medications ({prescriptionItems.length})
              </Text>
              {prescriptionItems.map((item) => (
                <View key={item.id} style={styles.prescriptionItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.prescriptionMedName}>
                      {item.medication_name}
                    </Text>
                    <Text style={styles.prescriptionMedDetail}>
                      {item.dosage} • {item.frequency}x {item.frequency_unit} for{' '}
                      {item.duration} • Route: {item.route}
                    </Text>
                    {item.instructions ? (
                      <Text style={styles.prescriptionMedDetail}>
                        "{item.instructions}"
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    onPress={() => removePrescriptionItem(item.id)}
                    style={styles.deleteBtn}
                  >
                    <Text style={styles.deleteBtnText}>🗑</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, styles.amberBtn, { marginTop: 16 }]}
            onPress={() => {
              if (
                pendingSubmitAction === 'outpatient' ||
                pendingSubmitAction === 'session'
              )
                completeOutpatientConsultation(false);
              else if (pendingSubmitAction === 'admission')
                requestAdmissionConsultation(false);
              else if (pendingSubmitAction === 'inpatient')
                completeInpatientConsultation(false);
            }}
          >
            <Text style={styles.primaryBtnText}>✓ Complete Session</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ============================================================
  // MAIN LIST VIEW
  // ============================================================
  return (
    <ScreenTemplate title="Consultations">
      <View style={styles.container}>
        {/* Search Bar */}

        <TextInput
          style={styles.searchInput}
          placeholder="🔍 Search patient..."
          value={search}
          onChangeText={setSearch}
        />

        {/* Tabs */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'queue' && styles.tabActive]}
            onPress={() => setActiveTab('queue')}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'queue' && styles.tabTextActive,
              ]}
            >
              Consultation Queue
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'upcoming' && styles.tabActive]}
            onPress={() => setActiveTab('upcoming')}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'upcoming' && styles.tabTextActive,
              ]}
            >
              Upcoming Today
            </Text>
          </TouchableOpacity>
        </View>

        {/* Table */}
        {loading ? (
          <ActivityIndicator
            size="large"
            color="#3b82f6"
            style={{ marginTop: 40 }}
          />
        ) : filtered.length === 0 ? (
          <Text style={styles.emptyText}>No records found.</Text>
        ) : (
          <ScrollView
            style={styles.tableWrapper}
            horizontal
            showsHorizontalScrollIndicator
          >
            <View style={{ minWidth: isTablet ? '100%' : 700 }}>
              {/* Header row */}
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { width: 170 }]}>Patient</Text>
                <Text style={[styles.th, { width: 130 }]}>Type / Room</Text>
                <Text style={[styles.th, { width: 90 }]}>Time</Text>
                <Text style={[styles.th, { width: 110 }]}>Status</Text>
                <Text style={[styles.th, { width: 140 }]}>Actions</Text>
              </View>

              {/* Rows */}
              {filtered.map((a, idx) => {
                const status = a.consultation_status || a.status || 'waiting';
                const dateVal =
                  status === 'completed' || status === 'admitted'
                    ? a.updated_at
                    : a.created_at;
                const isItemAdmitted = Boolean(a.admission_id || a.admission || a.consultation_type?.startsWith('inpatient'));
                const isInitial = a.consultation_type === 'inpatient_initial';
                const roomNum = a.admission?.room?.room_number || a.room?.room_number;

                return (
                  <View
                    key={a.id}
                    style={[
                      styles.tableRow,
                      idx % 2 === 0 && styles.tableRowEven,
                    ]}
                  >
                    <Text
                      style={[styles.td, { width: 170, fontWeight: '600' }]}
                      numberOfLines={1}
                    >
                      {a.patient?.first_name} {a.patient?.last_name}
                    </Text>
                    <View style={{ width: 130 }}>
                      {isItemAdmitted ? (
                        <View>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: isInitial ? '#1d4ed8' : '#047857' }}>
                            {isInitial ? 'Inpatient Initial' : 'Ward Round'}
                          </Text>
                          {roomNum ? (
                            <Text style={{ fontSize: 11, color: '#64748b' }}>
                              🛏 Room {roomNum}
                            </Text>
                          ) : null}
                        </View>
                      ) : (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569' }}>
                          OPD
                        </Text>
                      )}
                    </View>
                    <Text
                      style={[styles.td, { width: 90, color: '#64748b' }]}
                      numberOfLines={1}
                    >
                      {dateVal
                        ? new Date(dateVal).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </Text>
                    <View style={{ width: 110 }}>
                      <View
                        style={[
                          styles.badge,
                          status === 'in_session' && styles.badgeActive,
                          status === 'completed' && styles.badgeCompleted,
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            status === 'in_session' && styles.badgeTextActive,
                            status === 'completed' &&
                              styles.badgeTextCompleted,
                          ]}
                        >
                          {status === 'in_session'
                            ? 'Active'
                            : status === 'completed'
                            ? 'Completed'
                            : 'Waiting'}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={[styles.openBtn, { width: 140 }]}
                      onPress={() => openConsultationSession(a)}
                    >
                      <Text style={styles.openBtnText}>🩺 Open Form</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        )}

        {!isTablet && filtered.length > 0 ? (
          <Text style={styles.scrollHint}>← Swipe to see more →</Text>
        ) : null}
      </View>

      {renderConsultationModal()}
    </ScreenTemplate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // Header / search / tabs
  headerRow: { marginBottom: 12 },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#1e293b' },

  searchInput: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    fontSize: 14,
  },

  tabsRow: {
    flexDirection: 'row',
    gap: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    marginBottom: 16,
  },
  tab: {
    paddingVertical: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: '#3b82f6' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#64748b' },
  tabTextActive: { color: '#3b82f6' },

  // Table
  tableWrapper: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    backgroundColor: '#fff',
    maxHeight: 500,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  th: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  tableRowEven: { backgroundColor: '#fafbfc' },
  td: { fontSize: 14, color: '#1e293b' },

  // Badges
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: '#f3f4f6',
    alignSelf: 'flex-start',
  },
  badgeActive: { backgroundColor: '#dbeafe' },
  badgeCompleted: { backgroundColor: '#dcfce7' },
  badgeText: { fontSize: 11, fontWeight: '600', color: '#6b7280' },
  badgeTextActive: { color: '#0369a1' },
  badgeTextCompleted: { color: '#166534' },

  openBtn: {
    backgroundColor: '#1d64c1',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  openBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },

  emptyText: {
    color: '#94a3b8',
    textAlign: 'center',
    paddingVertical: 40,
    fontSize: 14,
  },
  scrollHint: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    paddingVertical: 8,
    fontStyle: 'italic',
  },

  // Modal
  modalRoot: { flex: 1, backgroundColor: '#f8fafc' },
  modalScroll: { flex: 1 },
  modalScrollContent: { padding: 16, paddingBottom: 60 },
  backButton: { marginBottom: 16 },
  backText: { color: '#64748b', fontSize: 14, fontWeight: '600' },

  successBanner: {
    padding: 12,
    backgroundColor: '#dcfce7',
    borderRadius: 8,
    marginBottom: 16,
  },
  successText: { color: '#166534', fontWeight: '600' },
  errorBanner: {
    padding: 12,
    backgroundColor: '#fee2e2',
    borderRadius: 8,
    marginBottom: 16,
  },
  errorText: { color: '#991b1b', fontWeight: '600' },

  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  modalPatientName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  modalMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },

  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  statusPillActive: { backgroundColor: '#dbeafe' },
  statusPillCompleted: { backgroundColor: '#dcfce7' },
  statusPillText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  statusPillTextActive: { color: '#0369a1' },
  statusPillTextCompleted: { color: '#166534' },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 16,
  },

  triageBox: {
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#3b82f6',
    marginBottom: 16,
  },
  triageLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  triageText: { fontSize: 14, color: '#334155', lineHeight: 20 },

  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    fontSize: 14,
    color: '#0f172a',
  },
  textArea: { minHeight: 90, textAlignVertical: 'top' },

  vitalsRow: { flexDirection: 'row', gap: 8 },
  vitalInput: { flex: 1 },

  twoCol: { flexDirection: 'row', gap: 12 },

  dosageRow: { flexDirection: 'row' },
  unitSelect: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderLeftWidth: 0,
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  unitSelectText: { fontSize: 14, color: '#334155', fontWeight: '600' },

  primaryBtn: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  greenBtn: { backgroundColor: '#10b981' },
  blueBtn: { backgroundColor: '#3b82f6' },
  amberBtn: { backgroundColor: '#f59e0b' },
  primaryBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Prescription
  prescriptionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 8,
    marginBottom: 12,
  },
  closeFormText: { color: '#64748b', fontSize: 12, fontWeight: '600' },
  prescriptionBody: {
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  prescriptionListTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  prescriptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  prescriptionMedName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  prescriptionMedDetail: { fontSize: 12, color: '#64748b' },
  deleteBtn: {
    backgroundColor: '#fee2e2',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: { color: '#ef4444', fontSize: 16 },

  // Dialog
  dialogOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialogBox: {
    backgroundColor: '#fff',
    padding: 24,
    borderRadius: 12,
    width: '100%',
    maxWidth: 420,
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
    textAlign: 'center',
    marginBottom: 8,
  },
  dialogText: {
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 20,
    fontSize: 14,
  },
  cancelBtn: { marginTop: 12, alignItems: 'center' },
  cancelBtnText: { color: '#94a3b8', fontWeight: '600', fontSize: 14 },
});