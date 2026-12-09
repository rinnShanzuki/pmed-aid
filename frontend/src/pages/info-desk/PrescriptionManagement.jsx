import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useRealtimeSync } from '../../contexts/RealtimeSyncContext';
import { Search, Plus, Printer, X, FileSignature, Eye, QrCode, ArrowLeft, Send, Stethoscope, Clock, User, Copy, Check } from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import PatientPrescriptionWorkspace from '../../components/common/PatientPrescriptionWorkspace';
import { formatRxDateTime, groupPrescriptionsByPatient } from '../../utils/prescriptionGrouping';
import { validateMedicationItem } from '../../utils/validation';
import { openHomeMedicationSheetPrint } from '../../utils/hospitalFormPrints';

export default function PrescriptionManagement() {
  const { on, off } = useRealtimeSync();
  const [prescriptions, setPrescriptions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [medications, setMedications] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [nurses, setNurses] = useState([]);
  const [search, setSearch] = useState('');
  const [sortOption, setSortOption] = useState('recent-old');
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') || 'all';
  });
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    setCurrentPage(1);
  }, [search, dateFilter, activeTab, sortOption]);
  const [modal, setModal] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('modal') || null;
  }); // 'add' | 'view' | 'handover' | null
  const [encodeStep, setEncodeStep] = useState(1); // 1: Form, 2: Review, 3: QR
  const [encodedPrescription, setEncodedPrescription] = useState(null);
  const [generatedQR, setGeneratedQR] = useState('');
  const [generatedQRImage, setGeneratedQRImage] = useState('');
  const [viewData, setViewData] = useState(null);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [encodingPrescriptionId, setEncodingPrescriptionId] = useState(null);
  const [form, setForm] = useState({ patient_id: '', admission_id: '', doctor_id: '', type: 'in_hospital', notes: '' });
  const [items, setItems] = useState([{ medication_name: '', dosage: '', dosage_unit: 'mg', frequency: 1, frequency_unit: 'daily', duration: '', route: 'oral', instructions: '', start_time: '', interval_hours: '24' }]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function fetchPrescriptions() {
    try {
      const { data } = await api.get('/prescriptions');
      setPrescriptions(data.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  async function fetchDropdowns() {
    try {
      const [pRes, dRes, mRes, aRes, nRes] = await Promise.all([
        api.get('/patients'),
        api.get('/users', { params: { role: 'doctor' } }),
        api.get('/medications'),
        api.get('/admissions', { params: { status: 'admitted' } }),
        api.get('/users', { params: { role: 'nurse' } })
      ]);
      setPatients(pRes.data.data);
      setDoctors(dRes.data.data);
      setMedications(mRes.data.data);
      setAdmissions(aRes.data.data);
      setNurses(nRes.data.data);
    } catch (err) { console.error(err); }
  }

  useEffect(() => {
    fetchPrescriptions();
    fetchDropdowns();

    const handlePrescriptionChange = () => {
      fetchPrescriptions();
    };

    on('prescription:created', handlePrescriptionChange);
    on('prescription:updated', handlePrescriptionChange);

    return () => {
      off('prescription:created', handlePrescriptionChange);
      off('prescription:updated', handlePrescriptionChange);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const queryTab = params.get('tab');
    const targetTab = queryTab || location.state?.tab;
    if (targetTab && ['all', 'inpatient', 'discharge'].includes(targetTab)) {
      setActiveTab(targetTab);
    }

    const queryFilter = params.get('filter');
    const targetFilter = queryFilter !== null ? queryFilter : location.state?.filter;
    if (targetFilter === 'recent') {
      setDateFilter('recent');
    } else if (targetFilter === '') {
      setDateFilter('');
    }

    const modalParam = params.get('modal') || location.state?.modal;
    if (modalParam === 'handover') {
      setModal('handover');
    }

    const targetPrescriptionId = params.get('viewPrescriptionId') || location.state?.viewPrescriptionId;
    if (targetPrescriptionId) {
      api.get(`/prescriptions/${targetPrescriptionId}`).then(({ data: rxData }) => {
        setViewData(rxData.data);
        setModal('view');
      }).catch(console.error);
    } else if ((location.state?.viewConsultationId || location.state?.viewPatientId) && prescriptions.length > 0) {
      const targetRx = prescriptions.find(rx =>
        (location.state.viewConsultationId && String(rx.consultation_id) === String(location.state.viewConsultationId)) ||
        (location.state.viewPatientId && String(rx.patient_id) === String(location.state.viewPatientId))
      );
      if (targetRx) {
        api.get(`/prescriptions/${targetRx.id}`).then(({ data: rxData }) => {
          setViewData(rxData.data);
          setModal('view');
        }).catch(console.error);
      }
    }
  }, [location.search, location.state, prescriptions]);

  function addItem() {
    setItems([...items, { medication_name: '', dosage: '', dosage_unit: 'mg', frequency: 1, frequency_unit: 'daily', duration: '', route: 'oral', instructions: '', start_time: '', interval_hours: '24' }]);
  }

  function removeItem(idx) { if (items.length > 1) setItems(items.filter((_, i) => i !== idx)); }
  function updateItem(idx, field, value) {
    setItems(items.map((it, i) => {
      if (i !== idx) return it;
      let updates = { [field]: value };
      if (field === 'frequency' || field === 'frequency_unit') {
        const freq = field === 'frequency' ? parseFloat(value) : parseFloat(it.frequency);
        const unit = field === 'frequency_unit' ? value : it.frequency_unit;
        if (unit === 'hourly') updates.interval_hours = '';
        else if (unit === 'daily' && freq > 0) updates.interval_hours = (24 / freq).toString();
        else updates.interval_hours = '';
      }
      return { ...it, ...updates };
    }));
  }

  function openAdd() {
    setForm({ patient_id: '', admission_id: '', doctor_id: '', type: 'in_hospital', notes: '' });
    setItems([{ medication_name: '', dosage: '', dosage_unit: 'mg', frequency: 1, frequency_unit: 'daily', duration: '', route: 'oral', instructions: '', start_time: '', interval_hours: '24' }]);
    setError('');
    setEncodeStep(1);
    setEncodedPrescription(null);
    setGeneratedQR('');
    setEncodingPrescriptionId(null);
    setModal('add');
  }

  function openEncodeForPending(rx) {
    setForm({ patient_id: rx.patient_id, admission_id: rx.admission_id, doctor_id: rx.doctor_id, type: rx.type, notes: rx.notes || '' });
    if (rx.items && rx.items.length > 0) {
      setItems(rx.items.map(it => {
        const freq = it.frequency || 1;
        const unit = it.frequency_unit || 'daily';
        let calculatedInterval = it.interval_hours;
        if (!calculatedInterval && unit === 'daily' && freq > 0) {
          calculatedInterval = (24 / freq).toString();
        }
        return {
          medication_name: it.medication_name || '',
          dosage: it.dosage ? it.dosage.split(' ')[0] : '',
          dosage_unit: it.dosage_unit || (it.dosage && it.dosage.split(' ')[1]) || 'mg',
          frequency: freq,
          frequency_unit: unit,
          duration: it.duration || '',
          route: it.route || 'oral',
          instructions: it.instructions || '',
          start_time: it.start_time || '',
          interval_hours: calculatedInterval ? String(calculatedInterval) : (unit === 'daily' ? '24' : '')
        };
      }));
    } else {
      setItems([{ medication_name: '', dosage: '', dosage_unit: 'mg', frequency: 1, frequency_unit: 'daily', duration: '', route: 'oral', instructions: '', start_time: '', interval_hours: '24' }]);
    }
    setError('');
    setEncodeStep(1);
    setEncodedPrescription(null);
    setGeneratedQR('');
    setEncodingPrescriptionId(rx.id);
    setModal('add');
  }

  async function openView(id) {
    try {
      const { data } = await api.get(`/prescriptions/${id}`);
      setViewData(data.data); setModal('view');
    } catch (err) { console.error(err); }
  }

  async function handleSubmit(e) {
    e.preventDefault(); setError('');

    if (encodeStep === 2) {
      try {
        let res;
        const cleanedItems = items.map(item => ({
          ...item,
          dosage: `${item.dosage} ${item.dosage_unit}`
        }));

        if (encodingPrescriptionId) {
          res = await api.post(`/prescriptions/${encodingPrescriptionId}/items`, { items: cleanedItems });
        } else {
          res = await api.post('/prescriptions', { ...form, items: cleanedItems });
        }
        setEncodedPrescription(res.data.data || null);
        setGeneratedQR(res.data.qr_code || '');
        setGeneratedQRImage(res.data.qr_image || '');
        setSuccess('Prescription encoded successfully!');
        fetchPrescriptions();
        setEncodeStep(3);
        setTimeout(() => setSuccess(''), 3000);
      } catch (err) { setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to encode prescription.'); }
    }
  }

  function handleNext(e) {
    e.preventDefault();
    setError('');
    const formEl = document.getElementById('encode-prescription-form');
    if (formEl && !formEl.checkValidity()) {
      formEl.reportValidity();
      return;
    }
    if (!form.patient_id) {
      setError('Please select a patient.');
      return;
    }
    if (!encodingPrescriptionId && !form.doctor_id) {
      setError('Please select a prescribing doctor.');
      return;
    }
    if (!items || items.length === 0) {
      setError('Please add at least one medication item.');
      return;
    }
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const itemErr = validateMedicationItem(it, { requireDuration: false });
      if (itemErr) {
        setError(`Item ${i + 1}: ${itemErr}`);
        return;
      }
    }
    setEncodeStep(2);
  }

  function handlePrintDischarge(rx) {
    try {
      const matchedAdmission =
        rx.admission ||
        admissions.find((a) => String(a.id) === String(rx.admission_id)) ||
        null;
      openHomeMedicationSheetPrint({
        prescription: rx,
        admission: matchedAdmission,
        patient: rx.patient,
        doctor: rx.doctor,
      });
    } catch (err) {
      alert('Failed to print Home Medication Sheet.');
    }
  }

  async function handlePrintWristband(rx) {
    try {
      const { data: qrRes } = await api.get(`/qr-codes/patient/${rx.patient_id}`);
      let qr = qrRes.data.find(q => String(q.prescription_id) === String(rx.id) && q.type === 'in_hospital')
        || qrRes.data.find(q => q.type === 'in_hospital' && String(q.admission_id || '') === String(rx.admission_id || ''));

      const matchedAdmission =
        (rx.admission?.room ? rx.admission : null) ||
        (qr?.admission?.room ? qr.admission : null) ||
        (qr?.prescription?.admission?.room ? qr.prescription.admission : null) ||
        admissions.find(a => String(a.id) === String(rx.admission_id) || String(a.patient_id) === String(rx.patient_id));
      const roomLabel = matchedAdmission?.room?.room_number || 'N/A';
      const bedLabel = matchedAdmission?.bed?.bed_number || '';

      const printWindow = window.open('', '', 'width=400,height=320');
      printWindow.document.write(`
        <html>
          <head>
            <title>Admission Wristband</title>
            <style>
              body { font-family: sans-serif; padding: 20px; margin: 0; text-align: center; }
              .wristband { border: 2px dashed #ccc; padding: 20px; display: inline-block; }
              .qr-img { width: 150px; height: 150px; margin-top: 8px; }
              h2 { margin: 8px 0 4px; font-size: 1.2rem; }
              .room-bed { margin: 0 0 6px; font-size: 0.92rem; font-weight: 600; color: #334155; }
              p { margin: 0; font-size: 0.9rem; color: #555; }
            </style>
          </head>
          <body>
            <div class="wristband">
              <h2>${rx.patient?.first_name} ${rx.patient?.last_name}</h2>
              <p class="room-bed">Room: ${roomLabel}${bedLabel ? ` &bull; Bed: ${bedLabel}` : ''}</p>
              ${qr ? `<img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${qr.code}" class="qr-img" />
              <p style="font-size: 0.7rem; margin-top: 5px;">${qr.code}</p>` : '<p>No QR Code generated</p>'}
            </div>
          </body>
        </html>
      `);
      printWindow.document.close(); printWindow.focus();
      setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
    } catch (err) { alert('Failed to generate wristband QR.'); }
  }

  async function handleAssignNurse(nurseId) {
    if (!viewData?.admission_id) return;
    try {
      await api.put(`/admissions/${viewData.admission_id}`, { assigned_nurse_id: nurseId || null });
      alert('Nurse assigned successfully.');
      // Optional: Refresh viewData or fetchPrescriptions if we want to reflect it locally, 
      // but viewData itself doesn't hold admission directly yet, except maybe through a refetch
    } catch (err) {
      alert('Failed to assign nurse.');
    }
  }

  // Auto-fill admission when patient changes
  function onPatientChange(patientId) {
    setForm(f => ({ ...f, patient_id: patientId }));
    const adm = admissions.find(a => String(a.patient_id) === String(patientId));
    if (adm) setForm(f => ({ ...f, patient_id: patientId, admission_id: adm.id }));
  }

  const isVisible = (rx) => {
    if (rx.type === 'outpatient') return false;
    return rx.admission_id != null; // Inpatient & discharge prescriptions belong to an admission
  };

  const handovers = prescriptions.filter(rx => rx.status === 'pending_encoding' && isVisible(rx));
  const handoverCount = handovers.length;

  const filtered = prescriptions.filter(rx => {
    if (!isVisible(rx)) return false;

    // Doctor handovers awaiting encoding must NOT appear in the main prescription table yet
    if (rx.status === 'pending_encoding') return false;

    if (activeTab === 'inpatient' && rx.type !== 'in_hospital') return false;
    if (activeTab === 'discharge' && rx.type !== 'discharge') return false;

    if (dateFilter === 'recent') {
      const createdDate = new Date(rx.created_at || rx.createdAt).getTime();
      const sevenDaysAgo = new Date().getTime() - (7 * 24 * 60 * 60 * 1000);
      if (createdDate < sevenDaysAgo) return false;
    }

    if (!search) return true;
    const q = search.toLowerCase();
    const name = `${rx.patient?.first_name || ''} ${rx.patient?.last_name || ''}`.toLowerCase();
    const meds = (rx.items || []).map(it => it.medication_name || '').join(' ').toLowerCase();
    return name.includes(q) || meds.includes(q);
  });

  const baseEncoded = prescriptions.filter(rx => rx.status !== 'pending_encoding' && isVisible(rx));
  const dischargeCount = groupPrescriptionsByPatient(baseEncoded.filter(rx => rx.type === 'discharge')).length;
  const inpatientCount = groupPrescriptionsByPatient(baseEncoded.filter(rx => rx.type === 'in_hospital')).length;
  const allCount = groupPrescriptionsByPatient(baseEncoded).length;

  const groupedPatients = groupPrescriptionsByPatient(filtered);
  const sortedAndFiltered = [...groupedPatients].sort((a, b) => {
    const dateA = a.latestTimestamp || 0;
    const dateB = b.latestTimestamp || 0;
    const nameA = (a.patientName || '').toLowerCase();
    const nameB = (b.patientName || '').toLowerCase();
    const idA = Number(a.patientId) || 0;
    const idB = Number(b.patientId) || 0;

    switch (sortOption) {
      case 'old-recent': return dateA - dateB;
      case 'recent-old': return dateB - dateA;
      case 'a-z': return nameA.localeCompare(nameB);
      case 'z-a': return nameB.localeCompare(nameA);
      case 'id-asc': return idA - idB;
      case 'id-desc': return idB - idA;
      default: return dateB - dateA;
    }
  });

  const totalItems = sortedAndFiltered.length;
  const paginatedItems = sortedAndFiltered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const selectedPatientGroup = selectedPatientId != null
    ? groupPrescriptionsByPatient(baseEncoded).find(g => String(g.patientId) === String(selectedPatientId)) || null
    : null;

  if (modal === 'view' && viewData) {
    return (
      <div style={{ maxWidth: 850, margin: '0 auto', paddingBottom: 40 }}>
        <button
          onClick={() => {
            setModal(null);
            setViewData(null);
            navigate('/info-desk/prescriptions' + (activeTab !== 'all' ? `?tab=${activeTab}` : ''), { replace: true });
          }}
          style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '12px 0', fontSize: '0.95rem', fontWeight: 600, marginBottom: 16 }}
        >
          <ArrowLeft size={18} /> {selectedPatientId ? 'Back to Patient Prescriptions' : 'Back to Prescriptions'}
        </button>

        <div className="id-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ background: 'var(--search-box-bg, #0f172a)', padding: '24px 32px', borderBottom: '1px solid var(--divider-color, #1e293b)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ margin: '0 0 4px 0', color: 'var(--text-main, #f8fafc)', fontSize: '1.5rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Prescription Record</h2>
              <div style={{ color: 'var(--text-muted, #94a3b8)', fontSize: '0.9rem' }}>Record ID: {viewData.id} • Generated on {new Date(viewData.created_at || viewData.createdAt).toLocaleDateString()}</div>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              {!['cancelled', 'pending_encoding'].includes(viewData.status?.toLowerCase()) && (
                viewData.type === 'discharge' ? (
                  <button className="action-btn" onClick={() => handlePrintDischarge(viewData)} style={{ background: '#10b981', color: '#fff' }}>
                    <Printer size={16} /> Print Prescription
                  </button>
                ) : !['completed', 'discharged'].includes(viewData.status?.toLowerCase()) ? (
                  <button className="action-btn outline" onClick={() => handlePrintWristband(viewData)} style={{ border: '1px solid var(--input-border, #334155)', background: 'var(--input-bg, #162035)', color: 'var(--text-main, #f8fafc)' }}>
                    <QrCode size={16} /> Print QR Code
                  </button>
                ) : null
              )}
            </div>
          </div>

          <div style={{ padding: '32px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 32, marginBottom: 32 }}>
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted, #94a3b8)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>Patient Details</div>
                <div style={{ fontSize: '1.1rem', color: 'var(--text-main, #f8fafc)', fontWeight: 600 }}>{viewData.patient?.first_name} {viewData.patient?.last_name}</div>
                <div style={{ color: 'var(--text-muted, #94a3b8)', fontSize: '0.9rem', marginTop: 4 }}>ID: {viewData.patient?.id}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted, #94a3b8)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>Physician Details</div>
                <div style={{ fontSize: '1.1rem', color: 'var(--text-main, #f8fafc)', fontWeight: 600 }}>{viewData.doctor?.first_name} {viewData.doctor?.last_name}</div>
                <div style={{ color: 'var(--text-muted, #94a3b8)', fontSize: '0.9rem', marginTop: 4 }}>Status: {viewData.status === 'active' ? 'Active' : viewData.status} | Type: {viewData.type?.replace('_', ' ')}</div>
              </div>
            </div>

            <div style={{ borderTop: '2px solid var(--divider-color, #1e293b)', paddingTop: 32, marginBottom: 32 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted, #94a3b8)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 16 }}>Prescribed Medications</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--divider-color, #1e293b)' }}>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem', fontWeight: 600 }}>Medication Name</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem', fontWeight: 600 }}>Dosage</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem', fontWeight: 600 }}>Frequency</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem', fontWeight: 600 }}>Schedule</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem', fontWeight: 600 }}>Duration</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem', fontWeight: 600 }}>Route</th>
                  </tr>
                </thead>
                <tbody>
                  {viewData.items?.map((it, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--divider-color, #1e293b)' }}>
                      <td style={{ padding: '16px 8px', color: 'var(--text-main, #f8fafc)', fontWeight: 500 }}>
                        {it.medication_name}
                        {it.instructions && <div style={{ fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)', marginTop: 4, fontWeight: 400 }}>Note: {it.instructions}</div>}
                      </td>
                      <td style={{ padding: '16px 8px', color: 'var(--text-main, #f8fafc)' }}>{it.dosage}</td>
                      <td style={{ padding: '16px 8px', color: 'var(--text-main, #f8fafc)' }}>{it.frequency}x {it.frequency_unit}</td>
                      <td style={{ padding: '16px 8px', color: 'var(--text-main, #f8fafc)' }}>{it.start_time ? `${it.start_time.slice(0, 5)}` : 'Auto'} {it.interval_hours ? ` (q${it.interval_hours}h)` : ''}</td>
                      <td style={{ padding: '16px 8px', color: 'var(--text-main, #f8fafc)' }}>{it.duration}</td>
                      <td style={{ padding: '16px 8px', color: 'var(--text-main, #f8fafc)' }}>{it.route?.replace('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {viewData.notes && (
              <div style={{ background: 'rgba(234, 179, 8, 0.1)', border: '1px solid rgba(234, 179, 8, 0.25)', padding: 16, borderRadius: 8, fontSize: '0.95rem', marginBottom: 32 }}>
                <strong style={{ display: 'block', marginBottom: 4, color: '#facc15' }}>Physician Notes:</strong>
                <span style={{ color: 'var(--text-main, #f8fafc)' }}>{viewData.notes}</span>
              </div>
            )}

            <ViewQrSection viewData={viewData} />
          </div>
        </div>
      </div>
    );
  }

  // ── Handover List View ──
  if (modal === 'handover') {
    return (
      <div style={{ maxWidth: 900, margin: '0 auto', paddingBottom: 40 }}>
        <button
          onClick={() => {
            setModal(null);
            navigate('/info-desk/prescriptions' + (activeTab !== 'all' ? `?tab=${activeTab}` : ''), { replace: true });
          }}
          style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '12px 0', fontSize: '0.95rem', fontWeight: 600, marginBottom: 16 }}
        >
          <ArrowLeft size={18} /> Back to Prescriptions
        </button>

        <div className="id-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ background: 'var(--search-box-bg, #0f172a)', padding: '24px 32px', borderBottom: '1px solid var(--divider-color, #1e293b)' }}>
            <h2 style={{ margin: '0 0 4px 0', color: 'var(--text-main, #f8fafc)', fontSize: '1.4rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 12 }}>
              <Send size={22} color="#f59e0b" /> Doctor Handovers
            </h2>
            <p style={{ color: 'var(--text-muted, #94a3b8)', fontSize: '0.9rem', margin: 0 }}>Consultations handed over by doctors for prescription encoding.</p>
          </div>

          <div style={{ padding: '24px 32px' }}>
            {handovers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 20px', color: '#94a3b8' }}>
                <Send size={48} style={{ marginBottom: 16, opacity: 0.4 }} />
                <p style={{ fontSize: '1rem', margin: 0 }}>No pending handovers from doctors.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {handovers.map(rx => (
                  <div key={rx.id} style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', background: '#fff', transition: 'box-shadow 0.2s' }}>
                    <div style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                          <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#eff6ff', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <User size={20} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '1.05rem' }}>
                              {rx.patient?.first_name} {rx.patient?.last_name}
                            </div>
                            <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                              Prescribed by {rx.doctor?.first_name} {rx.doctor?.last_name}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 16, fontSize: '0.85rem', color: '#64748b', marginBottom: 12 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Clock size={14} /> {new Date(rx.created_at || rx.createdAt).toLocaleDateString()}
                          </span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Stethoscope size={14} /> {rx.type?.replace('_', ' ')}
                          </span>
                        </div>

                        {rx.notes && (
                          <div style={{ background: '#fefce8', border: '1px solid #fef08a', padding: '12px 16px', borderRadius: 8, fontSize: '0.9rem', color: '#854d0e' }}>
                            <strong style={{ display: 'block', marginBottom: 4, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Doctor's Notes:</strong>
                            <span style={{ whiteSpace: 'pre-wrap' }}>{rx.notes}</span>
                          </div>
                        )}
                      </div>

                      <button
                        className="action-btn primary"
                        onClick={() => { setModal(null); setTimeout(() => openEncodeForPending(rx), 50); }}
                        style={{ whiteSpace: 'nowrap', alignSelf: 'center' }}
                      >
                        <FileSignature size={16} /> Encode Prescription
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!modal && selectedPatientGroup) {
    return (
      <PatientPrescriptionWorkspace
        group={selectedPatientGroup}
        onBack={() => setSelectedPatientId(null)}
        onViewOrder={(id) => openView(id)}
        onPrintWristband={handlePrintWristband}
        onPrintDischarge={handlePrintDischarge}
      />
    );
  }

  return (
    <>
      {success && <div style={{ padding: '12px 16px', background: '#dcfce7', color: '#166534', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>{success}</div>}

      <div className="id-card">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
          {dateFilter === 'recent' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f0fdf4', color: '#22c55e', padding: '8px 14px', borderRadius: 8, fontSize: '0.88rem', fontWeight: 600, minHeight: 42 }}>
              Showing Last 7 Days
              <button onClick={() => setDateFilter('')} style={{ background: 'transparent', border: 'none', color: '#22c55e', cursor: 'pointer', padding: 0, display: 'flex' }}><X size={14} /></button>
            </div>
          )}
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              placeholder="Search prescriptions..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ padding: '10px 14px 10px 38px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', width: '100%', minHeight: 42, boxSizing: 'border-box', background: '#fff' }}
            />
          </div>
          <select
            value={sortOption}
            onChange={e => setSortOption(e.target.value)}
            style={{ padding: '10px 14px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', outline: 'none', background: '#fff', color: '#0f172a', minHeight: 42, flex: '0 1 180px', minWidth: 150, cursor: 'pointer' }}
          >
            <option value="recent-old">Sort by: Newest First</option>
            <option value="old-recent">Sort by: Oldest First</option>
            <option value="a-z">Sort by: Patient (A-Z)</option>
            <option value="z-a">Sort by: Patient (Z-A)</option>
            <option value="id-asc">Sort by: ID (Low to High)</option>
            <option value="id-desc">Sort by: ID (High to Low)</option>
          </select>
          <button
            className="action-btn primary"
            onClick={() => {
              setModal('handover');
              navigate('/info-desk/prescriptions?modal=handover', { replace: true });
            }}
            style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8, minHeight: 42 }}
          >
            <Send size={16} /> Handover ({handoverCount})
            {handoverCount > 0 && (
              <span style={{
                position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: '50%',
                background: '#ef4444', color: '#fff', fontSize: '0.72rem', fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(239,68,68,0.4)'
              }}>{handoverCount}</span>
            )}
          </button>
        </div>

        <div className="id-tabs-row">
          <button
            onClick={() => {
              setActiveTab('all');
              navigate('/info-desk/prescriptions?tab=all', { replace: true });
            }}
            className={`id-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
          >
            All ({allCount})
          </button>
          <button
            onClick={() => {
              setActiveTab('inpatient');
              navigate('/info-desk/prescriptions?tab=inpatient', { replace: true });
            }}
            className={`id-tab-btn ${activeTab === 'inpatient' ? 'active' : ''}`}
          >
            In-Hospital ({inpatientCount})
          </button>
          <button
            onClick={() => {
              setActiveTab('discharge');
              navigate('/info-desk/prescriptions?tab=discharge', { replace: true });
            }}
            className={`id-tab-btn ${activeTab === 'discharge' ? 'active' : ''}`}
          >
            Discharge ({dischargeCount})
          </button>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 56, color: '#64748b' }}>
            Loading prescriptions...
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="id-empty-state">
            <div className="id-empty-icon-wrap">
              <FileSignature size={28} />
            </div>
            <h4 className="id-empty-title">
              {search || dateFilter || activeTab !== 'all' ? 'No Matching Prescriptions' : 'No Prescriptions Recorded'}
            </h4>
            <p className="id-empty-subtitle">
              {search || dateFilter || activeTab !== 'all'
                ? 'No prescription records match your current search query or active filters. Try resetting the filters.'
                : 'Prescriptions issued by physicians will appear here for inpatient and discharge encoding.'}
            </p>
          </div>
        ) : (
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Orders &amp; Purpose</th>
                  <th>Medications</th>
                  <th>Status</th>
                  <th>Last Prescribed</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map(grp => {
                  const latestRx = grp.latestOrder;
                  return (
                    <tr key={grp.patientId}>
                      <td>
                        <strong>{grp.patientName}</strong>
                        <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: 2 }}>
                          ID #{grp.patientId}
                          {grp.patient?.patient_type ? ` • ${grp.patient.patient_type.replace('_', ' ')}` : ''}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {grp.inHospitalCount > 0 && (
                            <span className="badge inpatient">{grp.inHospitalCount} In-Hospital</span>
                          )}
                          {grp.dischargeCount > 0 && (
                            <span className="badge discharged">{grp.dischargeCount} Discharge</span>
                          )}
                        </div>
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        <div style={{ fontSize: '0.88rem', fontWeight: 500 }}>{grp.medPreview}</div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
                          {grp.totalOrders} order(s) • {grp.totalItems} item(s)
                        </div>
                      </td>
                      <td>
                        {grp.activeCount > 0 ? (
                          <span className="badge active">{grp.activeCount} Active</span>
                        ) : (
                          <span className="badge completed">Completed</span>
                        )}
                      </td>
                      <td style={{ fontSize: '0.86rem', color: '#64748b' }}>
                        {formatRxDateTime(latestRx)}
                      </td>
                      <td>
                        <button
                          className="action-btn outline"
                          onClick={() => setSelectedPatientId(grp.patientId)}
                          title="View Patient Prescriptions"
                          style={{ minHeight: 34, padding: '6px 12px' }}
                        >
                          <Eye size={14} style={{ marginRight: 6 }} /> View Prescriptions ({grp.totalOrders})
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          <Pagination
            currentPage={currentPage}
            totalItems={totalItems}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="patients"
          />
        </div>
      )}
      </div>

      {/* Encode Modal */}
      {modal === 'add' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 720 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>
                  {encodeStep === 1 ? 'Step 1: Encode Prescription' :
                    encodeStep === 2 ? 'Step 2: Review Prescription' :
                      form.type === 'discharge' ? 'Step 3: Home Medication Sheet Ready' : 'Step 3: Generate QR Code'}
                </h3>
                <p className="modal-subtitle">
                  {encodeStep === 1 ? 'Add medication schedules and dosage instructions.' :
                    encodeStep === 2 ? (form.type === 'discharge' ? 'Verify take-home medication details before saving.' : 'Verify all details before generating schedules and QR.') :
                      (form.type === 'discharge' ? 'Ready to print the RUR Hospital Home Medication Sheet.' : 'Ready to print for in-hospital medication administration.')}
                </p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal"><X size={20} /></button>
            </div>
            <form id="encode-prescription-form" className="modal-form" onSubmit={handleSubmit}>
              <div className="modal-body" style={{ maxHeight: '62vh', overflowY: 'auto' }}>
                {error && <div className="modal-alert-error">{error}</div>}

                {encodeStep === 1 && (
                  <>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <div className="modal-section-title" style={{ margin: 0 }}>Medication Items</div>
                        <button type="button" className="admin-btn-secondary" onClick={addItem} style={{ minHeight: 34, padding: '0 12px', fontSize: '0.82rem' }}><Plus size={14} /> Add Item</button>
                      </div>
                      {items.map((it, idx) => (
                        <div key={idx} className="modal-subcard" style={{ marginBottom: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                            <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Item {idx + 1}</span>
                            {items.length > 1 && <button type="button" onClick={() => removeItem(idx)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>Remove</button>}
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12 }}>
                            <div className="modal-form-group" style={{ gridColumn: 'span 2' }}><label>Medication *</label><input value={it.medication_name} onChange={e => updateItem(idx, 'medication_name', e.target.value)} required list={`med-list-${idx}`} />
                              <datalist id={`med-list-${idx}`}>{medications.map(m => <option key={m.id} value={m.name} />)}</datalist></div>
                            <div className="modal-form-group" style={{ gridColumn: 'span 2' }}>
                              <label>Dosage *</label>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <input style={{ flex: 1 }} value={it.dosage} onChange={e => updateItem(idx, 'dosage', e.target.value)} required placeholder="e.g. 500" />
                                <select style={{ width: '84px' }} value={it.dosage_unit} onChange={e => updateItem(idx, 'dosage_unit', e.target.value)}>
                                  <option>mg</option><option>ml</option><option>g</option><option>mcg</option><option>IU</option>
                                </select>
                              </div>
                            </div>
                            <div className="modal-form-group"><label>Frequency</label><input type="number" min="1" max="24" value={it.frequency} onChange={e => updateItem(idx, 'frequency', e.target.value)} /></div>
                            <div className="modal-form-group"><label>Freq Unit</label>
                              <select value={it.frequency_unit} onChange={e => updateItem(idx, 'frequency_unit', e.target.value)}>
                                <option value="hourly">Hourly</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
                              </select></div>
                            <div className="modal-form-group" style={{ gridColumn: 'span 2' }}><label>Duration</label><input value={it.duration} onChange={e => updateItem(idx, 'duration', e.target.value)} placeholder="e.g. 7 Days" /></div>
                            <div className="modal-form-group"><label>Route</label>
                              <select value={it.route} onChange={e => updateItem(idx, 'route', e.target.value)}>
                                <option>oral</option><option>IV</option><option>IM</option><option>SC</option><option>topical</option><option>inhalation</option>
                              </select></div>
                            <div className="modal-form-group"><label>Start Time</label>
                              <input type="time" value={it.start_time || ''} onChange={e => updateItem(idx, 'start_time', e.target.value)} /></div>
                            <div className="modal-form-group"><label>Interval (hrs)</label>
                              <input type="number" step="0.5" min="0.5" max="168" value={it.interval_hours || ''} onChange={e => updateItem(idx, 'interval_hours', e.target.value)} placeholder="e.g. 24" /></div>
                            <div className="modal-form-group"><label>Instructions</label><input value={it.instructions} onChange={e => updateItem(idx, 'instructions', e.target.value)} placeholder="Take after meals" /></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {encodeStep === 2 && (
                  <div className="modal-subcard">
                    <h4 style={{ marginTop: 0, marginBottom: 16, borderBottom: '1px solid rgba(148,163,184,0.22)', paddingBottom: 8 }}>Prescription Summary</h4>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                      <div>
                        <span style={{ display: 'block', fontSize: '0.8rem', opacity: 0.7, marginBottom: 4 }}>Patient</span>
                        <strong style={{ fontSize: '1rem' }}>{patients.find(p => String(p.id) === String(form.patient_id))?.first_name} {patients.find(p => String(p.id) === String(form.patient_id))?.last_name}</strong>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '0.8rem', opacity: 0.7, marginBottom: 4 }}>Prescribing Doctor</span>
                        <strong style={{ fontSize: '1rem' }}>{doctors.find(d => String(d.id) === String(form.doctor_id))?.last_name}</strong>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '0.8rem', opacity: 0.7, marginBottom: 4 }}>Prescription Type</span>
                        <strong style={{ textTransform: 'capitalize' }}>{form.type?.replace('_', ' ')}</strong>
                      </div>
                      {form.notes && (
                        <div style={{ gridColumn: '1 / -1' }}>
                          <span style={{ display: 'block', fontSize: '0.8rem', opacity: 0.7, marginBottom: 4 }}>Notes</span>
                          <span style={{ fontStyle: 'italic' }}>{form.notes}</span>
                        </div>
                      )}
                    </div>

                    <div className="modal-section-title" style={{ marginBottom: 12 }}>Medication Items ({items.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {items.map((it, idx) => (
                        <div key={idx} className="modal-subcard" style={{ padding: 14 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                            <strong style={{ fontSize: '1.02rem' }}>{it.medication_name}</strong>
                            <span style={{ background: 'rgba(59,130,246,0.14)', color: '#38bdf8', padding: '3px 8px', borderRadius: 6, fontSize: '0.78rem', fontWeight: 600 }}>{it.route}</span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, fontSize: '0.88rem' }}>
                            <div><span style={{ opacity: 0.68, display: 'block', fontSize: '0.75rem', marginBottom: 2 }}>Dosage</span><strong>{it.dosage}</strong></div>
                            <div><span style={{ opacity: 0.68, display: 'block', fontSize: '0.75rem', marginBottom: 2 }}>Frequency</span><strong>{it.frequency}x {it.frequency_unit}</strong></div>
                            <div><span style={{ opacity: 0.68, display: 'block', fontSize: '0.75rem', marginBottom: 2 }}>Schedule</span><strong>{it.start_time ? `${it.start_time.slice(0, 5)}` : 'Auto'} {it.interval_hours ? ` (q${it.interval_hours}h)` : ''}</strong></div>
                            <div><span style={{ opacity: 0.68, display: 'block', fontSize: '0.75rem', marginBottom: 2 }}>Duration</span><strong>{it.duration}</strong></div>
                          </div>
                          {it.instructions && (
                            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed rgba(148,163,184,0.25)', fontSize: '0.84rem' }}>
                              <span style={{ opacity: 0.68, marginRight: 8 }}>Instructions:</span>
                              <span style={{ fontStyle: 'italic' }}>{it.instructions}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {encodeStep === 3 && (
                  form.type === 'discharge' ? (
                    <div style={{ textAlign: 'center', padding: '20px 0' }}>
                      <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'rgba(22, 163, 74, 0.16)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', fontSize: '1.8rem' }}>✓</div>
                      <h3 style={{ margin: '0 0 8px 0' }}>Take-Home Prescription Saved</h3>
                      <p style={{ opacity: 0.72, marginBottom: 0 }}>Click below to print the official Home Medication Sheet.</p>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '16px 0' }}>
                      <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'rgba(22, 163, 74, 0.16)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', fontSize: '1.8rem' }}>✓</div>
                      <h3 style={{ margin: '0 0 8px 0' }}>QR Code Generated</h3>
                      <p style={{ opacity: 0.72, marginBottom: 20 }}>This QR code allows the nurse to scan and confirm medication administration.</p>
                      {generatedQRImage ? (
                        <img src={generatedQRImage} alt="Prescription QR" style={{ width: 200, height: 200, background: '#fff', border: '1px solid rgba(148,163,184,0.28)', borderRadius: 12, padding: 8 }} />
                      ) : (
                        <div style={{ padding: 32, opacity: 0.65 }}>Generating QR code...</div>
                      )}
                      <p style={{ fontWeight: 500, fontSize: '0.8rem', opacity: 0.7, marginTop: 12, wordBreak: 'break-all' }}>{generatedQR}</p>
                    </div>
                  )
                )}

              </div>
              <div className="modal-footer">
                {encodeStep === 1 && (
                  <>
                    <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Cancel</button>
                    <button type="button" className="admin-btn-primary" onClick={handleNext}>Next: Review</button>
                  </>
                )}
                {encodeStep === 2 && (
                  <>
                    <button type="button" className="admin-btn-secondary" onClick={() => setEncodeStep(1)}>Back to Edit</button>
                    <button type="submit" className="admin-btn-primary">
                      {form.type === 'discharge' ? 'Confirm & Save Prescription' : 'Confirm & Generate QR'}
                    </button>
                  </>
                )}
                {encodeStep === 3 && (
                  <>
                    <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Done</button>
                    <button type="button" className="admin-btn-primary" onClick={() => {
                      if (form.type === 'discharge') {
                        const pat = patients.find(p => String(p.id) === String(form.patient_id));
                        const doc = doctors.find(d => String(d.id) === String(form.doctor_id));
                        const adm = admissions.find(a => String(a.id) === String(form.admission_id)) || null;
                        openHomeMedicationSheetPrint({
                          prescription: encodedPrescription || { items, notes: form.notes, created_at: new Date().toISOString() },
                          admission: adm,
                          patient: pat,
                          doctor: doc,
                        });
                      } else {
                        const pw = window.open('', '', 'width=600,height=600');
                        pw.document.write(`
                           <html><head><title>Prescription QR</title></head>
                           <body style="text-align:center; padding: 50px; font-family: sans-serif;">
                             <h3 style="color:#475569; margin-bottom:8px">PMed-Aid</h3>
                             <img src="${generatedQRImage}" style="width:250px;height:250px" />
                             <p style="margin-top:16px; font-size:0.9rem; color:#64748b">Scan to confirm medication administration.</p>
                             <p style="font-size:0.8rem; color:#94a3b8; word-break:break-all">${generatedQR}</p>
                             <script>setTimeout(function(){window.print()},300);</script>
                           </body></html>
                         `);
                        pw.document.close();
                      }
                    }}>
                      {form.type === 'discharge' ? (
                        <><Printer size={16} style={{ marginRight: 6 }} /> Print Home Medication Sheet</>
                      ) : (
                        <><QrCode size={16} style={{ marginRight: 6 }} /> Print QR Code</>
                      )}
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

    </>
  );
}

const lbl = { display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--label-color, #475569)', marginBottom: 4 };
const inp = { width: '100%', padding: '8px 12px', border: '1px solid var(--input-border, #e2e8f0)', borderRadius: 8, fontSize: '0.85rem', boxSizing: 'border-box', background: 'var(--input-bg, #fff)', color: 'var(--text-main, #0f172a)' };
const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const modalBox = { background: 'var(--modal-bg, #fff)', color: 'var(--text-main, #0f172a)', borderRadius: 16, width: '100%', maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--modal-border, rgba(226, 232, 240, 0.8))', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)' };

function ViewQrSection({ viewData }) {
  const [qrImage, setQrImage] = useState(null);
  const [qrCode, setQrCode] = useState('');
  const [qrAdmission, setQrAdmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const isDischargeRx = viewData?.type === 'discharge';

  useEffect(() => {
    if (isDischargeRx) {
      setLoading(false);
      return;
    }
    if (!viewData?.patient_id || !viewData?.id) return;
    (async () => {
      try {
        const { data } = await api.get(`/qr-codes/patient/${viewData.patient_id}`);
        const qr = data.data.find(q => String(q.prescription_id) === String(viewData.id) && q.type !== 'discharge');
        if (qr) {
          setQrImage(qr.qr_image);
          setQrCode(qr.code);
          setQrAdmission(qr.admission || qr.prescription?.admission || null);
        }
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    })();
  }, [viewData, isDischargeRx]);

  if (isDischargeRx) return null;
  if (loading) return <div style={{ textAlign: 'center', padding: 32, color: '#64748b' }}>Loading QR code...</div>;
  if (!qrImage) return null;

  const resolvedAdm = viewData?.admission?.room ? viewData.admission : qrAdmission;
  const roomNumber = resolvedAdm?.room?.room_number || null;
  const bedNumber = resolvedAdm?.bed?.bed_number || null;

  const handleCopy = () => {
    navigator.clipboard.writeText(qrCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{ borderTop: '2px solid var(--divider-color, #1e293b)', paddingTop: 32 }}>
      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted, #94a3b8)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 16 }}>
        Medication Delivery Confirmation QR Code
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 32, padding: 24, background: 'var(--search-box-bg, #0f172a)', borderRadius: 12, border: '1px solid var(--divider-color, #1e293b)', flexWrap: 'wrap' }}>
        <div style={{ textAlign: 'center' }}>
          <img src={qrImage} alt="Patient QR Code" style={{ width: 160, height: 160, borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', padding: 6, boxSizing: 'border-box' }} />
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted, #94a3b8)', marginTop: 6, fontWeight: 500 }}>
            Scan to Confirm Delivery
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main, #f8fafc)', marginBottom: 6 }}>
            Scan to Confirm Medication Delivery
          </div>
          {roomNumber && (
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 10px',
              borderRadius: 6,
              background: 'rgba(56, 189, 248, 0.14)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              color: '#38bdf8',
              fontSize: '0.82rem',
              fontWeight: 700,
              marginBottom: 8,
            }}>
              Room: {roomNumber}{bedNumber ? ` • Bed: ${bedNumber}` : ''}
            </div>
          )}
          <div style={{ fontSize: '0.86rem', color: 'var(--text-muted, #94a3b8)', lineHeight: 1.5, marginBottom: 14 }}>
            This QR code is used by hospital staff to confirm that the prescribed medication has been successfully delivered and received for this admitted patient.
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <button
              type="button"
              onClick={handleCopy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 6, border: '1px solid var(--input-border, #334155)', background: 'var(--input-bg, #162035)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main, #f8fafc)', cursor: 'pointer' }}
            >
              {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
              {copied ? 'Code Copied!' : 'Copy QR Code'}
            </button>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted, #94a3b8)', wordBreak: 'break-all', fontFamily: 'monospace' }}>Code: {qrCode}</div>
        </div>
      </div>
    </div>
  );
}
