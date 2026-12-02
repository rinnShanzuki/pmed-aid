import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useRealtimeSync } from '../../contexts/RealtimeSyncContext';
import { Search, Plus, X, ClipboardList, CheckCircle } from 'lucide-react';
import Pagination from '../../components/common/Pagination';

const sectionLabel = { fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 16 };
const lbl = { display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--label-color, #334155)', marginBottom: 8 };
const inp = { width: '100%', padding: '11px 14px', border: '1px solid var(--input-border, #cbd5e1)', borderRadius: 8, fontSize: '0.9rem', boxSizing: 'border-box', background: 'var(--input-bg, #fff)', color: 'var(--text-main, #0f172a)', transition: 'border-color 0.2s', outline: 'none' };
const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const modalBox = { background: 'var(--modal-bg, #fff)', color: 'var(--text-main, #0f172a)', borderRadius: 16, width: '100%', maxWidth: 580, maxHeight: '90vh', overflow: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)', border: '1px solid var(--modal-border, rgba(226, 232, 240, 0.8))' };

export default function OpdManagement() {
  const { on, off } = useRealtimeSync();
  const [consultations, setConsultations] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const location = useLocation();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [sortOption, setSortOption] = useState('recent-old');
  const [dateFilter, setDateFilter] = useState('');
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') || 'arrivals';
  }); // arrivals, outpatient
  const [loading, setLoading] = useState(true);
  const [tabCounts, setTabCounts] = useState({ arrivals: 0, outpatient: 0 });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    setCurrentPage(1);
  }, [search, dateFilter, activeTab, sortOption]);

  const [modal, setModal] = useState(null); // 'search-patient', 'new-patient', 'assign-doctor'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [patientForm, setPatientForm] = useState({
    first_name: '',
    last_name: '',
    date_of_birth: '',
    gender: 'male',
    contact_number: '',
    civil_status: 'single',
    address: ''
  });

  const [consultationForm, setConsultationForm] = useState({
    doctor_id: '',
    notes: '',
    chief_complaint: ''
  });

  async function fetchData(overrideTab) {
    const currentTab = overrideTab || activeTab;
    setLoading(true);
    try {
      const [arr, out] = await Promise.all([
        api.get('/consultations', { params: { status: 'waiting,in_session', consultation_type: 'opd' } }),
        api.get('/consultations', { params: { admission_required: false, status: 'completed', consultation_type: 'opd' } })
      ]);

      const arrivalsData = arr.data.data || [];
      const outpatientData = out.data.data || [];

      setTabCounts({
        arrivals: arrivalsData.length,
        outpatient: outpatientData.length
      });

      if (currentTab === 'arrivals') {
        setConsultations(arrivalsData);
      } else if (currentTab === 'outpatient') {
        setConsultations(outpatientData);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function fetchDropdowns() {
    try {
      const [pRes, dRes] = await Promise.all([
        api.get('/patients', { params: { status: 'active' } }),
        api.get('/users', { params: { role: 'doctor' } })
      ]);
      setPatients(pRes.data.data || []);
      setDoctors(dRes.data.data || []);
    } catch (err) {
      console.error(err);
    }
  }

  useEffect(() => {
    fetchData();
    fetchDropdowns();

    const handleCreated = (data) => {
      if (data?.consultation?.consultation_type === 'opd') {
        fetchData();
      }
    };
    const handleUpdated = () => {
      fetchData();
    };

    on('consultation:created', handleCreated);
    on('consultation:updated', handleUpdated);

    return () => {
      off('consultation:created', handleCreated);
      off('consultation:updated', handleUpdated);
    };
  }, [activeTab]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['arrivals', 'outpatient'].includes(tabParam)) {
      setActiveTab(tabParam);
      fetchData(tabParam);
    }
  }, [location.search]);

  function openNewConsultation() {
    setPatientSearch('');
    setSelectedPatient(null);
    setError('');
    setModal('search-patient');
  }

  function startNewPatient() {
    const parts = patientSearch.trim().split(/\s+/);
    const firstName = parts[0] || '';
    const lastName = parts.slice(1).join(' ') || '';
    setPatientForm({
      first_name: firstName,
      last_name: lastName,
      date_of_birth: '',
      gender: 'male',
      contact_number: '',
      civil_status: 'single',
      address: ''
    });
    setError('');
    setModal('new-patient');
  }

  function createNewPatient() {
    if (!patientForm.first_name.trim() || !patientForm.last_name.trim()) {
      setError('Please enter first and last name.');
      return;
    }
    setSelectedPatient({ ...patientForm, isNew: true });
    setConsultationForm({ doctor_id: '', notes: '', chief_complaint: '' });
    setError('');
    setModal('assign-doctor');
  }

  function selectSearchedPatient(patient) {
    setSelectedPatient(patient);
    setConsultationForm({ doctor_id: '', notes: '', chief_complaint: '' });
    setError('');
    setModal('assign-doctor');
  }

  async function handleSubmitConsultation(e) {
    e.preventDefault();
    if (!consultationForm.doctor_id) {
      setError('Please select an attending doctor.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      let finalPatientId = selectedPatient.id;
      if (selectedPatient.isNew) {
        const patientData = { ...selectedPatient, status: 'active', patient_type: 'outpatient' };
        delete patientData.isNew;
        const { data } = await api.post('/patients', patientData);
        finalPatientId = data.data.id;
      }

      await api.post('/consultations', {
        patient_id: finalPatientId,
        doctor_id: consultationForm.doctor_id,
        notes: consultationForm.notes,
        chief_complaint: consultationForm.chief_complaint || null,
        consultation_type: 'opd'
      });

      setSuccess('Patient queued for OPD consultation!');
      setModal(null);
      setSelectedPatient(null);
      fetchData();
      fetchDropdowns();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to queue patient.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const opdDoctors = doctors.filter((d) => {
    const dept = (d.department || '').toLowerCase();
    const email = (d.email || '').toLowerCase();
    const name = `${d.first_name || ''} ${d.last_name || ''}`.toLowerCase();

    // Exclude inpatient ward / ER doctors
    if (dept.includes('inpatient') || dept.includes('ward') || dept.includes('er')) return false;
    if (email.includes('sulit') || email.includes('gonzales') || email.includes('sonio') || email.includes('tesnado')) return false;
    if (name.includes('sulit') || name.includes('gonzales') || name.includes('mizpah') || name.includes('sonio') || name.includes('tesnado')) return false;

    // Only allow OPD doctors
    return dept.includes('opd') || email.includes('romero') || email.includes('decastro') || name.includes('joy') || name.includes('maria');
  });

  const filteredPatients = patients.filter((p) => {
    if (!patientSearch.trim()) return false;
    const name = `${p.first_name} ${p.last_name}`.toLowerCase();
    return name.includes(patientSearch.toLowerCase());
  });

  const filtered = consultations.filter((item) => {
    let matchSearch = true;
    if (search) {
      const name = `${item.patient?.first_name || ''} ${item.patient?.last_name || ''}`.toLowerCase();
      matchSearch = name.includes(search.toLowerCase());
    }

    let matchDate = true;
    if (dateFilter === 'today') {
      const today = new Date().toDateString();
      const itemDate = new Date(item.scheduled_time || item.created_at || 0).toDateString();
      matchDate = itemDate === today;
    }

    return matchSearch && matchDate;
  });

  const sortedAndFiltered = [...filtered].sort((a, b) => {
    const dateA = new Date(a.scheduled_time || a.created_at || 0).getTime();
    const dateB = new Date(b.scheduled_time || b.created_at || 0).getTime();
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
              <button className="action-btn primary" onClick={openNewConsultation}>
                <Plus size={16} /> Queue Patient
              </button>
            </div>
          </div>

          <div className="id-tabs-row">
            {[
              { id: 'arrivals', label: 'Consultation Queue' },
              { id: 'outpatient', label: 'Outpatient Checkouts' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  navigate(`/info-desk/opd?tab=${tab.id}`, { replace: true });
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
            Loading OPD records...
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="id-empty-state">
            <div className="id-empty-icon-wrap">
              <ClipboardList size={28} />
            </div>
            <h4 className="id-empty-title">
              {search || dateFilter ? 'No Matching Patient Records' : 'No Records in this Queue'}
            </h4>
            <p className="id-empty-subtitle">
              {search || dateFilter
                ? 'No patients match your search criteria. Try clearing the search query or changing filters.'
                : 'Outpatient arrivals and completed checkouts will be listed here.'}
            </p>
          </div>
        ) : (
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Assigned Doctor</th>
                  <th>Chief Complaint / Notes</th>
                  <th>Status / Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>
                        {item.patient?.first_name} {item.patient?.last_name}
                      </strong>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {item.patient?.gender ? item.patient.gender.charAt(0).toUpperCase() + item.patient.gender.slice(1) : ''}
                        {item.patient?.age ? ` • ${item.patient.age} yrs` : ''}
                        {item.patient?.contact_number ? ` • ${item.patient.contact_number}` : ''}
                      </div>
                    </td>

                    <td>
                      {item.doctor ? (
                        <>
                          <div style={{ fontWeight: 600 }}>
                            Dr. {item.doctor.first_name} {item.doctor.last_name}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{item.doctor.department || 'Outpatient Dept'}</div>
                        </>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>Unassigned</span>
                      )}
                    </td>

                    <td>
                      <div style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.chief_complaint || item.notes || item.diagnosis || <span style={{ color: '#94a3b8' }}>—</span>}
                      </div>
                    </td>

                    <td>
                      {activeTab === 'arrivals' && (
                        <span className={`badge ${item.status === 'waiting' ? 'warning' : 'info'}`}>
                          {item.status.replace('_', ' ')}
                        </span>
                      )}
                      {activeTab === 'outpatient' && <span className="badge success">Completed</span>}
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 4 }}>
                        {new Date(item.scheduled_time || item.created_at).toLocaleDateString()}
                      </div>
                    </td>

                    <td>
                      <button
                        className="action-btn outline"
                        style={{ fontSize: '0.8rem', padding: '4px 8px' }}
                        onClick={() => navigate(`/info-desk/patients/${item.patient_id}`)}
                      >
                        View Record
                      </button>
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

      {/* ── UNIFIED SEARCH / NEW PATIENT MODAL (EXACT ORIGINAL DESIGN) ── */}
      {modal === 'search-patient' && (
        <div style={overlay} onClick={() => setModal(null)}>
          <div style={{ ...modalBox, maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '28px 32px 24px', borderBottom: '1px solid var(--divider-color, #e2e8f0)' }}>
              <h3 style={{ margin: '0 0 4px 0', fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main, #0f172a)' }}>New Consultation</h3>
              <p style={{ margin: 0, color: 'var(--text-muted, #64748b)', fontSize: '0.88rem' }}>Search for a patient or create a new one.</p>
            </div>
            <div style={{ padding: '24px 32px 28px' }}>
              <div style={{ position: 'relative', marginBottom: 16 }}>
                <Search size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  placeholder="Enter patient name..."
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                  style={{ ...inp, paddingLeft: 40, padding: '12px 14px 12px 40px' }}
                  autoFocus
                />
              </div>
              <div style={{ maxHeight: 340, overflow: 'auto', border: '1px solid var(--divider-color, #e2e8f0)', borderRadius: 10, background: 'var(--search-box-bg, #fff)' }}>
                {filteredPatients.length > 0 &&
                  filteredPatients.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => selectSearchedPatient(p)}
                      style={{ padding: '14px 16px', borderBottom: '1px solid var(--divider-color, #f1f5f9)', cursor: 'pointer', transition: 'background 0.15s' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--search-item-hover, #f8fafc)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ fontWeight: 600, color: 'var(--text-main, #0f172a)', fontSize: '0.95rem' }}>
                        {p.first_name} {p.last_name}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: 2 }}>{p.contact_number || 'No contact'}</div>
                    </div>
                  ))}
                {patientSearch.trim() && filteredPatients.length === 0 && (
                  <div style={{ padding: '20px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.88rem' }}>
                    No matching patients found.
                  </div>
                )}
                {patientSearch.trim() && (
                  <div
                    onClick={startNewPatient}
                    style={{ padding: '14px 16px', borderTop: '1px solid var(--divider-color, #e2e8f0)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, transition: 'background 0.15s' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--search-item-hover, #eff6ff)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(59, 130, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8', flexShrink: 0 }}>
                      <Plus size={18} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, color: '#38bdf8', fontSize: '0.95rem' }}>Create new patient</div>
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: 1 }}>Register "{patientSearch.trim()}" as a new patient</div>
                    </div>
                  </div>
                )}
                {!patientSearch.trim() && filteredPatients.length === 0 && (
                  <div style={{ padding: '32px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.88rem' }}>
                    Start typing a name to search...
                  </div>
                )}
              </div>
            </div>
            <div style={{ padding: '0 32px 20px', textAlign: 'right' }}>
              <button type="button" className="action-btn outline" onClick={() => setModal(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── NEW PATIENT FORM MODAL (EXACT ORIGINAL DESIGN) ── */}
      {modal === 'new-patient' && (
        <div style={overlay} onClick={() => setModal(null)}>
          <div style={{ ...modalBox, maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '28px 32px 24px', borderBottom: '1px solid var(--divider-color, #e2e8f0)' }}>
              <h3 style={{ margin: '0 0 4px 0', fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main, #0f172a)' }}>Register New Patient</h3>
              <p style={{ margin: 0, color: 'var(--text-muted, #64748b)', fontSize: '0.88rem' }}>Fill in the patient's basic information below.</p>
            </div>
            <div style={{ padding: '28px 32px' }}>
              {error && <div style={{ padding: '12px 16px', background: '#fee2e2', color: '#991b1b', borderRadius: 8, fontSize: '0.88rem', marginBottom: 20, fontWeight: 500 }}>{error}</div>}
              <div style={sectionLabel}>Personal Information</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                <div>
                  <label style={lbl}>First Name <span style={{ color: '#ef4444' }}>*</span></label>
                  <input style={inp} value={patientForm.first_name} onChange={(e) => setPatientForm({ ...patientForm, first_name: e.target.value })} placeholder="e.g. Juan" />
                </div>
                <div>
                  <label style={lbl}>Last Name <span style={{ color: '#ef4444' }}>*</span></label>
                  <input style={inp} value={patientForm.last_name} onChange={(e) => setPatientForm({ ...patientForm, last_name: e.target.value })} placeholder="e.g. Dela Cruz" />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                <div>
                  <label style={lbl}>Date of Birth</label>
                  <input
                    type="date"
                    style={inp}
                    max={new Date().toISOString().split('T')[0]}
                    value={patientForm.date_of_birth || ''}
                    onChange={(e) => setPatientForm({ ...patientForm, date_of_birth: e.target.value })}
                  />
                </div>
                <div>
                  <label style={lbl}>Gender</label>
                  <select style={inp} value={patientForm.gender} onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value })}>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
              </div>
              <div style={{ borderTop: '1px solid var(--divider-color, #f1f5f9)', paddingTop: 20 }}>
                <div style={sectionLabel}>Contact Details</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                  <div>
                    <label style={lbl}>Civil Status</label>
                    <select style={inp} value={patientForm.civil_status} onChange={(e) => setPatientForm({ ...patientForm, civil_status: e.target.value })}>
                      <option value="single">Single</option>
                      <option value="married">Married</option>
                      <option value="divorced">Divorced</option>
                      <option value="widowed">Widowed</option>
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>Contact Number</label>
                    <input style={inp} value={patientForm.contact_number} onChange={(e) => setPatientForm({ ...patientForm, contact_number: e.target.value })} placeholder="e.g. 09XX-XXX-XXXX" />
                  </div>
                </div>
                <div>
                  <label style={lbl}>Address</label>
                  <input style={inp} value={patientForm.address} onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })} placeholder="e.g. 123 Main St, City" />
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, padding: '16px 32px 24px', borderTop: '1px solid var(--divider-color, #e2e8f0)' }}>
              <button type="button" className="action-btn outline" onClick={() => setModal('search-patient')}>
                Cancel
              </button>
              <button type="button" className="action-btn primary" onClick={createNewPatient}>
                Continue to Doctor Assignment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ASSIGN DOCTOR & QUEUE MODAL (EXACT ORIGINAL DESIGN) ── */}
      {modal === 'assign-doctor' && selectedPatient && (
        <div style={overlay} onClick={() => setModal(null)}>
          <div style={{ ...modalBox, maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '28px 32px 24px', borderBottom: '1px solid var(--divider-color, #e2e8f0)' }}>
              <h3 style={{ margin: '0 0 4px 0', fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main, #0f172a)' }}>Queue Consultation</h3>
              <p style={{ margin: 0, color: 'var(--text-muted, #64748b)', fontSize: '0.88rem' }}>Assign a doctor for this patient.</p>
            </div>
            <div style={{ margin: '24px 32px 0', padding: '16px 20px', background: 'var(--search-box-bg, #f8fafc)', borderRadius: 10, border: '1px solid var(--divider-color, #e2e8f0)', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-main, #0f172a)', fontSize: '1rem' }}>
                  {selectedPatient.first_name} {selectedPatient.last_name}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted, #64748b)' }}>
                  {selectedPatient.isNew ? 'New Patient Registration' : `Patient ID: ${selectedPatient.id}`}
                </div>
              </div>
            </div>
            <form onSubmit={handleSubmitConsultation}>
              <div style={{ padding: '24px 32px' }}>
                {error && <div style={{ padding: '12px 16px', background: '#fee2e2', color: '#991b1b', borderRadius: 8, fontSize: '0.88rem', marginBottom: 20, fontWeight: 500 }}>{error}</div>}
                <div style={{ marginBottom: 20 }}>
                  <label style={lbl}>Attending Doctor (OPD) <span style={{ color: '#ef4444' }}>*</span></label>
                  <select
                    style={inp}
                    value={consultationForm.doctor_id}
                    onChange={(e) => setConsultationForm({ ...consultationForm, doctor_id: e.target.value })}
                    required
                  >
                    <option value="">Select attending OPD doctor</option>
                    {opdDoctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.first_name.startsWith('Dr.') ? '' : 'Dr. '}{d.first_name} {d.last_name} ({d.department || 'OPD'})
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ marginBottom: 20 }}>
                  <label style={lbl}>Chief Complaint</label>
                  <input
                    style={inp}
                    placeholder="e.g. Fever, persistent cough"
                    value={consultationForm.chief_complaint}
                    onChange={(e) => setConsultationForm({ ...consultationForm, chief_complaint: e.target.value })}
                  />
                </div>
                <div>
                  <label style={lbl}>Notes & Complaints</label>
                  <textarea
                    style={{ ...inp, minHeight: 90, resize: 'vertical' }}
                    value={consultationForm.notes}
                    onChange={(e) => setConsultationForm({ ...consultationForm, notes: e.target.value })}
                    placeholder="Patient complaints, triage notes..."
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, padding: '16px 32px 24px', borderTop: '1px solid #e2e8f0' }}>
                <button type="button" className="action-btn outline" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="action-btn primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Queueing...' : 'Queue Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
