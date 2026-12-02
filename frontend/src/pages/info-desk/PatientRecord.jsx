import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import api from '../../services/api';
import {
  ArrowLeft, User, Stethoscope, Bed, Pill,
  FileText, Syringe, QrCode, Clock, Activity
} from 'lucide-react';
import '../../styles/patient-record.css'; // Will create this

export default function PatientRecord() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState('timeline');
  const [sortOption, setSortOption] = useState('recent-old');

  // Data states
  const [loading, setLoading] = useState(true);
  const [patient, setPatient] = useState(null);
  const [consultations, setConsultations] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [qrCodes, setQrCodes] = useState([]);

  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    async function fetchAllData() {
      try {
        setLoading(true);
        // Fetch all related data in parallel
        const [
          patRes, consRes, admRes, presRes, schedRes, qrRes
        ] = await Promise.all([
          api.get(`/patients/${id}`),
          api.get(`/consultations?patient_id=${id}`),
          api.get(`/admissions?patient_id=${id}`),
          api.get(`/prescriptions?patient_id=${id}`),
          api.get(`/schedules/patient/${id}`),
          api.get(`/qr-codes/patient/${id}`)
        ]);

        setPatient(patRes.data.data);
        setConsultations(consRes.data.data || []);
        setAdmissions(admRes.data.data || []);
        setPrescriptions(presRes.data.data || []);
        setSchedules(schedRes.data.data || []);
        setQrCodes(qrRes.data.data || []);
      } catch (err) {
        console.error("Failed to fetch patient record data:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchAllData();
  }, [id]);

  const tabs = [
    { id: 'info', label: 'Patient Info', icon: <User size={17} /> },
    { id: 'consultations', label: 'Consultations', icon: <Stethoscope size={17} /> },
    { id: 'admissions', label: 'Confinements', icon: <Bed size={17} /> },
    { id: 'prescriptions', label: 'Prescriptions', icon: <FileText size={17} /> },
    { id: 'medications', label: 'Medications', icon: <Pill size={17} /> },
    { id: 'administrations', label: 'Administrations', icon: <Syringe size={17} /> },
    { id: 'discharges', label: 'Discharges', icon: <Activity size={17} /> },
    { id: 'qrcodes', label: 'QR Bindings', icon: <QrCode size={17} /> },
    { id: 'timeline', label: 'Timeline', icon: <Clock size={17} /> },
  ];

  const getSorted = (arr, dateField = 'created_at') => {
    return [...arr].sort((a, b) => {
      const dateA = new Date(a[dateField] || 0).getTime();
      const dateB = new Date(b[dateField] || 0).getTime();
      const idA = a.id || 0;
      const idB = b.id || 0;

      switch (sortOption) {
        case 'old-recent': return dateA - dateB;
        case 'id-asc': return idA - idB;
        case 'id-desc': return idB - idA;
        case 'recent-old':
        default: return dateB - dateA;
      }
    });
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: '#64748b' }}>Loading Comprehensive Patient Record...</p>
      </div>
    );
  }

  if (!patient) {
    return (
      <div style={{ padding: 24 }}>
        <button className="action-btn outline" onClick={() => navigate(-1)}><ArrowLeft size={16} /> Back</button>
        <div style={{ marginTop: 24, padding: 32, textAlign: 'center', background: 'white', borderRadius: 12 }}>
          <h3 style={{ color: '#0f172a' }}>Patient Not Found</h3>
        </div>
      </div>
    );
  }

  return (
    <div className="patient-record-container">
      {/* Patient Header Card */}
      <div className="pr-header-card">
        <div className="pr-header">
          <div className="pr-header-left">
            <button className="pr-back-icon" onClick={() => navigate('/info-desk/registration')} title="Back to Patient Records">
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
                <span>{patient.age ? `${patient.age} yrs` : patient.date_of_birth}</span>
                <span className="dot">•</span>
                <span style={{ textTransform: 'capitalize' }}>{patient.gender}</span>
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
                      {patient.patient_type === 'pending_admission' ? 'Pending Admission' : patient.patient_type}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="pr-header-right" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {activeTab !== 'info' && (
              <select value={sortOption} onChange={e => setSortOption(e.target.value)} className="pr-sort-select">
                <option value="recent-old">Sort by: Newest First</option>
                <option value="old-recent">Sort by: Oldest First</option>
                {activeTab !== 'timeline' && <option value="id-desc">Sort by: ID (High to Low)</option>}
                {activeTab !== 'timeline' && <option value="id-asc">Sort by: ID (Low to High)</option>}
              </select>
            )}
          </div>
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
            {tabs.map(tab => (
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
          {activeTab === 'info' && <TabInformation patient={patient} />}
          {activeTab === 'consultations' && <TabConsultations consultations={getSorted(consultations)} />}
          {activeTab === 'admissions' && <TabAdmissions admissions={getSorted(admissions, 'admission_date')} />}
          {activeTab === 'prescriptions' && <TabPrescriptions prescriptions={getSorted(prescriptions)} />}
          {activeTab === 'medications' && <TabMedications prescriptions={prescriptions} sortOption={sortOption} />}
          {activeTab === 'administrations' && <TabAdministrations schedules={getSorted(schedules, 'scheduled_time')} />}
          {activeTab === 'discharges' && <TabDischarges admissions={getSorted(admissions, 'discharge_date')} />}
          {activeTab === 'qrcodes' && <TabQrCodes qrCodes={getSorted(qrCodes)} />}
          {activeTab === 'timeline' && (
            <TabTimeline
              consultations={consultations}
              admissions={admissions}
              prescriptions={prescriptions}
              schedules={schedules}
              qrCodes={qrCodes}
              sortOption={sortOption}
            />
          )}
        </div>
      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab Components
// ─────────────────────────────────────────────────────────────────────────────

function TabInformation({ patient }) {
  return (
    <div>
      <h3 className="pr-section-title">A. Patient Information</h3>
      <div className="pr-info-grid">
        <div className="info-group"><label>First Name</label><p>{patient.first_name}</p></div>
        <div className="info-group"><label>Last Name</label><p>{patient.last_name}</p></div>
        <div className="info-group"><label>Date of Birth</label><p>{patient.date_of_birth ? new Date(patient.date_of_birth).toLocaleDateString() : '—'}</p></div>
        <div className="info-group"><label>Gender</label><p style={{ textTransform: 'capitalize' }}>{patient.gender}</p></div>
        <div className="info-group"><label>Civil Status</label><p style={{ textTransform: 'capitalize' }}>{patient.civil_status || '—'}</p></div>
        <div className="info-group"><label>Contact Number</label><p>{patient.contact_number || '—'}</p></div>
        <div className="info-group"><label>Occupation</label><p>{patient.occupation || '—'}</p></div>
        <div className="info-group"><label>Place of Birth</label><p>{patient.place_of_birth || '—'}</p></div>
        <div className="info-group"><label>Religion</label><p>{patient.religion || '—'}</p></div>
        <div className="info-group"><label>Nationality</label><p>{patient.nationality || '—'}</p></div>
        <div className="info-group"><label>Next of Kin</label><p>{patient.next_of_kin || '—'}</p></div>
        <div className="info-group"><label>Relationship</label><p>{patient.relationship || '—'}</p></div>
        <div className="info-group"><label>Email Address</label><p>{patient.user?.email || 'No online account'}</p></div>
        <div className="info-group" style={{ gridColumn: '1 / -1' }}><label>Address</label><p>{patient.address || '—'}</p></div>
        {patient.emergency_contact_address && (
          <div className="info-group" style={{ gridColumn: '1 / -1' }}><label>Emergency Contact Address</label><p>{patient.emergency_contact_address}</p></div>
        )}
      </div>
    </div>
  );
}

function TabConsultations({ consultations }) {
  if (consultations.length === 0) return <EmptyState title="No Consultations Recorded" />;
  return (
    <div>
      <h3 className="pr-section-title">B. Consultations</h3>
      <div className="pr-list-container">
        {consultations.map(c => (
          <div key={c.id} className="pr-history-card">
            <div className="pr-card-header">
              <h4>Consultation #{String(c.id).padStart(4, '0')}</h4>
              <span className="pr-date">{new Date(c.status === 'completed' || c.status === 'admitted' ? c.updated_at : c.created_at).toLocaleString()}</span>
            </div>
            <div className="pr-card-body">
              <p><strong>Doctor:</strong> Dr. {c.doctor?.first_name} {c.doctor?.last_name}</p>
              <p><strong>Department:</strong> {c.department || '—'}</p>
              <p><strong>Chief Complaint:</strong> {c.chief_complaint || '—'}</p>
              <p><strong>Diagnosis:</strong> {c.diagnosis || c.assessment || '—'}</p>
              {c.vital_signs && (
                <p>
                  <strong>V/S:</strong> {[
                    c.vital_signs.bp && `BP: ${c.vital_signs.bp}`,
                    c.vital_signs.rr && `RR: ${c.vital_signs.rr}`,
                    c.vital_signs.wt && `WT: ${c.vital_signs.wt}kg`,
                    (c.vital_signs.pr || c.vital_signs.hr) && `PR: ${c.vital_signs.pr || c.vital_signs.hr}bpm`,
                    c.vital_signs.temp && `T: ${c.vital_signs.temp}°C`,
                    c.vital_signs.ht && `HT: ${c.vital_signs.ht}cm`,
                    c.vital_signs.o2_sat && `O2 Sat: ${c.vital_signs.o2_sat}%`
                  ].filter(Boolean).join(' | ') || '—'}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TabAdmissions({ admissions }) {
  if (admissions.length === 0) return <EmptyState title="No Confinements Recorded" />;
  return (
    <div>
      <h3 className="pr-section-title">C. Confinements & Admissions</h3>
      <div className="pr-list-container">
        {admissions.map(a => (
          <div key={a.id} className="pr-history-card">
            <div className="pr-card-header">
              <h4>Confinement #{String(a.id).padStart(4, '0')}</h4>
              <span className={`badge ${a.status === 'discharged' ? 'completed' : 'active'}`}>{a.status.toUpperCase()}</span>
            </div>
            <div className="pr-card-body">
              <p><strong>Admitted:</strong> {new Date(a.admission_date).toLocaleString()}</p>
              <p><strong>Discharged:</strong> {a.discharge_date ? new Date(a.discharge_date).toLocaleString() : 'Ongoing'}</p>
              <p><strong>Location:</strong> {a.room?.room_number || a.source_ward || 'Unassigned'}</p>
              <p><strong>Admitting Physician:</strong> {a.doctor
                ? `Dr. ${a.doctor.first_name} ${a.doctor.last_name}`
                : a.source_admitting_physician || 'Not linked'}</p>
              {a.age_at_admission !== null && a.age_at_admission !== undefined && (
                <p><strong>Age at admission:</strong> {a.age_at_admission}</p>
              )}
              {a.source_admitting_clerk && <p><strong>Admitting Clerk (source):</strong> {a.source_admitting_clerk}</p>}
              {(a.source_disposition || a.discharge_notes) && (
                <p><strong>Disposition:</strong> {a.source_disposition || a.discharge_notes}</p>
              )}
              {(a.source_result || a.condition_at_discharge) && (
                <p><strong>Outcome:</strong> {a.source_result || a.condition_at_discharge}</p>
              )}
              {a.notes && <p><strong>Admission Notes:</strong> {a.notes}</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TabPrescriptions({ prescriptions }) {
  const navigate = useNavigate();

  if (prescriptions.length === 0) return <EmptyState title="No Prescriptions Recorded" />;
  return (
    <div>
      <h3 className="pr-section-title">D. Prescriptions</h3>
      <div className="pr-list-container">
        {prescriptions.map(p => (
          <div key={p.id} className="pr-history-card">
            <div className="pr-card-header">
              <h4>Prescription #{String(p.id).padStart(4, '0')} ({p.type.replace('_', ' ')})</h4>
              <span className="pr-date">{new Date(p.created_at).toLocaleString()}</span>
            </div>
            <div className="pr-card-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <p style={{ margin: '0 0 4px 0' }}><strong>Doctor:</strong> Dr. {p.doctor?.first_name} {p.doctor?.last_name}</p>
                  <p style={{ margin: 0 }}><strong>Notes:</strong> {p.notes || '—'}</p>
                </div>
                <button
                  className="action-btn outline"
                  onClick={() => navigate('/info-desk/prescriptions', { state: { viewPrescriptionId: p.id } })}
                  title="View Prescription Record"
                  style={{ fontSize: '0.8rem', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <FileText size={14} /> View Record
                </button>
              </div>
              <div className="pr-nested-table">
                <table>
                  <thead><tr><th>Medication</th><th>Dosage</th><th>Frequency</th></tr></thead>
                  <tbody>
                    {p.items?.map(item => (
                      <tr key={item.id}>
                        <td>{item.medication_name}</td>
                        <td>{item.dosage}</td>
                        <td>{item.frequency}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TabMedications({ prescriptions, sortOption }) {
  // Extract all items from all prescriptions
  const allMeds = prescriptions.flatMap(p => p.items?.map(i => ({ ...i, prescription: p })) || []);

  const sortedMeds = [...allMeds].sort((a, b) => {
    const dateA = new Date(a.prescription.created_at || 0).getTime();
    const dateB = new Date(b.prescription.created_at || 0).getTime();
    const idA = a.id || 0;
    const idB = b.id || 0;

    switch (sortOption) {
      case 'old-recent': return dateA - dateB;
      case 'id-asc': return idA - idB;
      case 'id-desc': return idB - idA;
      case 'recent-old':
      default: return dateB - dateA;
    }
  });

  if (sortedMeds.length === 0) return <EmptyState title="No Medications Prescribed" />;
  return (
    <div>
      <h3 className="pr-section-title">E. Medications</h3>
      <table className="id-table">
        <thead>
          <tr>
            <th>Date Prescribed</th>
            <th>Medication</th>
            <th>Dosage</th>
            <th>Frequency</th>
            <th>Doctor</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {sortedMeds.map(m => (
            <tr key={m.id}>
              <td>{new Date(m.prescription.created_at).toLocaleDateString()}</td>
              <td><strong>{m.medication_name}</strong></td>
              <td>{m.dosage}</td>
              <td>{m.frequency}</td>
              <td>Dr. {m.prescription.doctor?.last_name}</td>
              <td><span className={`badge ${m.status === 'active' ? 'active' : 'completed'}`}>{m.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabAdministrations({ schedules }) {
  const administeredSchedules = (schedules || []).filter(
    s => s.status === 'administered' || s.status === 'completed'
  );

  if (administeredSchedules.length === 0) return <EmptyState title="No Administrations Recorded" message="No administered medications recorded yet." />;
  return (
    <div>
      <h3 className="pr-section-title">F. Administrations</h3>
      <table className="id-table">
        <thead>
          <tr>
            <th>Scheduled Time</th>
            <th>Medication</th>
            <th>Actual Admin Time</th>
            <th>Administered By</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {administeredSchedules.map(s => {
            const adminTime = s.administered_at || s.actual_administration_time;
            return (
              <tr key={s.id}>
                <td>{new Date(s.scheduled_time).toLocaleString()}</td>
                <td><strong>{s.prescriptionItem?.medication_name}</strong></td>
                <td>{adminTime ? new Date(adminTime).toLocaleString() : '—'}</td>
                <td>{s.administeredBy ? `Nurse ${s.administeredBy.last_name || s.administeredBy.first_name}` : '—'}</td>
                <td>
                  <span className={`badge ${s.status === 'completed' || s.status === 'administered' ? 'active' : s.status === 'missed' ? 'danger' : 'pending'}`} style={{ textTransform: 'capitalize' }}>
                    {s.status}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TabDischarges({ admissions }) {
  const discharges = admissions.filter(a => a.status === 'discharged' && a.discharge_date);
  if (discharges.length === 0) return <EmptyState title="No Discharges Recorded" />;
  return (
    <div>
      <h3 className="pr-section-title">G. Discharges</h3>
      <div className="pr-list-container">
        {discharges.map(d => (
          <div key={d.id} className="pr-history-card">
            <div className="pr-card-header">
              <h4>Discharge for Confinement #{String(d.id).padStart(4, '0')}</h4>
              <span className="pr-date">{new Date(d.discharge_date).toLocaleString()}</span>
            </div>
            <div className="pr-card-body">
              <p><strong>Final Diagnosis:</strong> {d.final_diagnosis || '—'}</p>
              <p><strong>Condition upon Discharge:</strong> {d.condition_at_discharge || '—'}</p>
              <p><strong>Summary:</strong> {d.discharge_summary || '—'}</p>
              <p><strong>Follow-up Date:</strong> {d.follow_up_date ? new Date(d.follow_up_date).toLocaleDateString() : '—'}</p>
              <p><strong>Follow-up Instructions:</strong> {d.follow_up_instructions || '—'}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TabQrCodes({ qrCodes }) {
  if (qrCodes.length === 0) return <EmptyState title="No QR Codes Bound" />;
  return (
    <div>
      <h3 className="pr-section-title">H. QR Bindings</h3>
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
          {qrCodes.map(q => (
            <tr key={q.id}>
              <td style={{ textTransform: 'capitalize' }}>{q.type.replace('_', ' ')}</td>
              <td><code>{q.code}</code></td>
              <td>{new Date(q.created_at).toLocaleDateString()}</td>
              <td>{q.first_scan_date ? new Date(q.first_scan_date).toLocaleDateString() : 'Never'}</td>
              <td>
                <span className={`badge ${q.status === 'bound' ? 'active' : q.status === 'active' ? 'pending' : 'danger'}`}>
                  {q.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabTimeline({ consultations, admissions, prescriptions, schedules, qrCodes, sortOption }) {
  // Aggregate all events into a unified timeline
  const events = useMemo(() => {
    const list = [];

    consultations.forEach(c => {
      list.push({
        id: `cons-${c.id}`,
        type: 'consultation',
        date: new Date(c.created_at),
        title: `Consultation with Dr. ${c.doctor?.last_name}`,
        desc: `Diagnosis: ${c.assessment || 'N/A'}`
      });
    });

    admissions.forEach(a => {
      const location = a.room?.room_number || a.source_ward || 'Unassigned';
      const physician = a.doctor
        ? `Dr. ${a.doctor.last_name}`
        : (a.source_admitting_physician || 'Not linked');
      list.push({
        id: `adm-${a.id}`,
        type: 'admission',
        date: new Date(a.admission_date),
        title: `Patient Admitted`,
        desc: `Location: ${location} | Admitting physician: ${physician}`
      });
      if (a.discharge_date) {
        list.push({
          id: `dis-${a.id}`,
          type: 'discharge',
          date: new Date(a.discharge_date),
          title: `Patient Discharged`,
          desc: `Final Diagnosis: ${a.final_diagnosis || 'N/A'}`
        });
      }
    });

    prescriptions.forEach(p => {
      list.push({
        id: `pres-${p.id}`,
        type: 'prescription',
        date: new Date(p.created_at),
        title: `Prescription Created (${p.type.replace('_', ' ')})`,
        desc: `${p.items?.length || 0} medications prescribed by Dr. ${p.doctor?.last_name}`
      });
    });

    schedules.forEach(s => {
      const adminTime = s.administered_at || s.actual_administration_time;
      if ((s.status === 'completed' || s.status === 'administered') && adminTime) {
        list.push({
          id: `admin-${s.id}`,
          type: 'administration',
          date: new Date(adminTime),
          title: `Medication Administered: ${s.prescriptionItem?.medication_name}`,
          desc: `Administered by Nurse ${s.administeredBy?.last_name || s.administeredBy?.first_name || ''}`
        });
      }
    });

    // Sort descending
    return list.sort((a, b) => {
      if (sortOption === 'old-recent') return a.date - b.date;
      return b.date - a.date;
    });
  }, [consultations, admissions, prescriptions, schedules, sortOption]);

  if (events.length === 0) return <EmptyState title="No Activity Timeline" />;

  return (
    <div>
      <h3 className="pr-section-title">I. Patient Record Timeline</h3>
      <div className="pr-timeline">
        {events.map((event, index) => (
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
  );
}

function EmptyState({ title }) {
  return (
    <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
      <h4 style={{ color: '#0f172a', marginBottom: 8 }}>{title}</h4>
      <p>There are no records available in this section yet.</p>
    </div>
  );
}
