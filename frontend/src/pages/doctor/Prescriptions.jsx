import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeSync } from '../../contexts/RealtimeSyncContext';
import { Search, FileSignature, Eye, ArrowLeft, Pill, Edit, Activity } from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import PatientPrescriptionWorkspace from '../../components/common/PatientPrescriptionWorkspace';
import { formatRxDateTime, groupPrescriptionsByPatient } from '../../utils/prescriptionGrouping';
import { validateMedicationItem } from '../../utils/validation';

export default function Prescriptions() {
  const { user } = useAuth();
  const { on, off } = useRealtimeSync();
  const [prescriptions, setPrescriptions] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;
  const [viewData, setViewData] = useState(null);
  const [adherenceStats, setAdherenceStats] = useState(null);
  const [editItem, setEditItem] = useState(null);
  const [editError, setEditError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [modal, setModal] = useState(null);

  async function handleUpdateItem(e) {
    e.preventDefault();
    setEditError('');
    const errMsg = validateMedicationItem(editItem, { requireDuration: true });
    if (errMsg) {
      setEditError(errMsg);
      return;
    }
    setIsUpdating(true);
    try {
      await api.put(`/prescriptions/items/${editItem.id}`, {
        ...editItem,
        medication_name: editItem.medication_name.trim(),
        dosage: editItem.dosage.trim(),
        duration: editItem.duration.trim(),
      });
      const { data } = await api.get(`/prescriptions/${viewData.id}`);
      setViewData(data.data);
      setEditItem(null);
    } catch (err) {
      console.error(err);
      setEditError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to update item.');
    } finally {
      setIsUpdating(false);
    }
  }

  async function fetchPrescriptions() {
    try {
      const { data } = await api.get('/prescriptions');
      setPrescriptions(data.data?.filter(rx => String(rx.doctor_id) === String(user?.id)) || []);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  useEffect(() => { 
    fetchPrescriptions();
    
    // Set up real-time listeners
    on('prescription:created', (data) => {
      if (String(data.prescription.doctor_id) === String(user?.id)) {
        setPrescriptions((prev) => [data.prescription, ...prev]);
      }
    });

    on('prescription:updated', (data) => {
      if (String(data.prescription.doctor_id) === String(user?.id)) {
        setPrescriptions((prev) =>
          prev.map(p => p.id === data.prescription.id ? data.prescription : p)
        );
      }
    });

    on('admission:created', () => {
      // Refresh prescriptions when new admission is created
      fetchPrescriptions();
    });

    return () => {
      off('prescription:created');
      off('prescription:updated');
      off('admission:created');
    };
  }, [user, on, off]);

  async function openView(id) {
    try {
      const { data } = await api.get(`/prescriptions/${id}`);
      setViewData(data.data);

      if (data.data.type === 'in_hospital' && data.data.patient_id) {
        try {
          const adh = await api.get(`/analytics/adherence?patient_id=${data.data.patient_id}`);
          setAdherenceStats(adh.data.data);
        } catch (e) {
          console.error(e);
          setAdherenceStats(null);
        }
      } else {
        setAdherenceStats(null);
      }

      setModal('view');
    } catch (err) { console.error(err); }
  }

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  const filtered = prescriptions.filter(rx => {
    if (!search) return true;
    const q = search.toLowerCase();
    const name = `${rx.patient?.first_name || ''} ${rx.patient?.last_name || ''}`.toLowerCase();
    const meds = (rx.items || []).map(it => it.medication_name || '').join(' ').toLowerCase();
    return name.includes(q) || meds.includes(q);
  });

  const groupedPatients = groupPrescriptionsByPatient(filtered);
  const paginatedRx = groupedPatients.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  const selectedPatientGroup = selectedPatientId != null
    ? groupPrescriptionsByPatient(prescriptions).find(g => String(g.patientId) === String(selectedPatientId)) || null
    : null;

  if (modal === 'view' && viewData) {
    return (
      <>
        <div style={{ padding: '0 0 40px 0' }}>
          <div style={{ marginBottom: 24 }}>
            <button onClick={() => setModal(null)} style={{ background: 'none', border: 'none', color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '0.9rem', padding: 0 }}>
              <ArrowLeft size={16} /> {selectedPatientId ? 'Back to Patient Prescriptions' : 'Back to Prescriptions'}
            </button>
          </div>

          <div className="doc-session-body" style={{ background: 'var(--admin-card-bg, #fff)', borderRadius: 12, boxShadow: 'var(--admin-shadow)', border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid var(--admin-card-border, #e2e8f0)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#38bdf8', width: 56, height: 56, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FileSignature size={28} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--admin-text, #0f172a)' }}>Prescription #{viewData.id}</h2>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-text-muted, #64748b)', marginTop: 4 }}>
                    Patient: <strong style={{ color: 'var(--admin-text, #0f172a)' }}>{viewData.patient?.first_name} {viewData.patient?.last_name}</strong> • Date: {new Date(viewData.created_at || viewData.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 24, marginBottom: 32 }}>
              <div style={{ background: 'var(--search-box-bg, #f8fafc)', padding: 16, borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                <label style={lbl}>Type</label>
                <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--admin-text, #1e293b)', fontWeight: 500, textTransform: 'capitalize' }}>{viewData.type?.replace('_', ' ')}</p>
              </div>
              <div style={{ background: 'var(--search-box-bg, #f8fafc)', padding: 16, borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                <label style={lbl}>Status</label>
                <div style={{ marginTop: 4 }}><span className={`badge ${viewData.status}`}>{viewData.status}</span></div>
              </div>
              {viewData.notes && (
                <div style={{ gridColumn: '1 / -1', background: 'var(--search-box-bg, #f8fafc)', padding: 16, borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
                  <label style={lbl}>Notes / Clinical Impression</label>
                  <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--admin-text, #1e293b)', lineHeight: '1.6' }}>{viewData.notes}</p>
                </div>
              )}
            </div>

            {adherenceStats && (
              <div style={{ marginBottom: 32, background: 'rgba(34, 197, 94, 0.08)', border: '1px solid rgba(34, 197, 94, 0.25)', padding: 20, borderRadius: 8 }}>
                <h3 style={{ margin: '0 0 12px 0', color: '#22c55e', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Activity size={18} /> Adherence Tracker
                </h3>
                <div className="doc-adherence-grid">
                  <div>
                    <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)', fontWeight: 600 }}>Compliance Rate</span>
                    <strong style={{ fontSize: '1.5rem', color: '#22c55e' }}>{adherenceStats.adherence_rate}%</strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)', fontWeight: 600 }}>Doses Completed</span>
                    <strong style={{ fontSize: '1.5rem', color: '#38bdf8' }}>{adherenceStats.completed} <span style={{ fontSize: '1rem', color: 'var(--admin-text-muted, #64748b)' }}>/ {adherenceStats.total_doses - adherenceStats.pending}</span></strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)', fontWeight: 600 }}>Missed / Skipped</span>
                    <strong style={{ fontSize: '1.5rem', color: '#f87171' }}>{adherenceStats.missed} / {adherenceStats.skipped}</strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)', fontWeight: 600 }}>Pending Doses</span>
                    <strong style={{ fontSize: '1.5rem', color: '#fbbf24' }}>{adherenceStats.pending}</strong>
                  </div>
                </div>
              </div>
            )}

            <div>
              <h3 style={{ margin: '0 0 16px 0', color: 'var(--admin-text, #1e293b)', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--admin-card-border, #e2e8f0)', paddingBottom: 8 }}>
                <Pill size={18} /> Medication Items
              </h3>
              {viewData.items?.length === 0 ? (
                <p style={{ color: 'var(--admin-text-muted, #94a3b8)' }}>No medication items.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {viewData.items?.map((it, i) => (
                    <div key={i} style={{ border: '1px solid var(--admin-card-border, #e2e8f0)', borderRadius: 8, overflow: 'hidden' }}>
                      <div style={{ padding: '12px 16px', background: 'var(--search-box-bg, #f8fafc)', borderBottom: '1px solid var(--admin-card-border, #e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ color: 'var(--admin-text, #334155)', fontSize: '0.95rem' }}>{it.medication_name}</strong>
                        <button onClick={() => { setEditError(''); setEditItem(it); }} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, color: 'var(--admin-accent, #3b82f6)', fontSize: '0.85rem' }}><Edit size={14} /> Edit</button>
                      </div>
                      <div className="doc-rx-item-grid" style={{ padding: '12px 16px' }}>
                        <div><span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)', marginBottom: 4 }}>Dosage</span><strong style={{ color: 'var(--admin-text, #0f172a)' }}>{it.dosage}</strong></div>
                        <div><span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: 4 }}>Frequency</span><strong style={{ color: '#0f172a' }}>{it.frequency}x / {it.frequency_unit}</strong></div>
                        <div><span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: 4 }}>Schedule</span><strong style={{ color: '#0f172a' }}>{it.start_time ? `${it.start_time.slice(0, 5)}` : 'Auto'} {it.interval_hours ? ` (q${it.interval_hours}h)` : ''}</strong></div>
                        <div><span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: 4 }}>Duration</span><strong style={{ color: '#0f172a' }}>{it.duration}</strong></div>
                        <div><span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: 4 }}>Route</span><strong style={{ color: '#0f172a' }}>{it.route}</strong></div>
                        {it.instructions && <div style={{ gridColumn: '1 / -1', marginTop: 8, paddingTop: 8, borderTop: '1px dashed #e2e8f0' }}><span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: 4 }}>Instructions</span><span style={{ color: '#334155', fontStyle: 'italic' }}>{it.instructions}</span></div>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        {editItem && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }} onClick={() => setEditItem(null)}>
            <div className="doc-session-body" style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 500, maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
              <h3 style={{ marginTop: 0, marginBottom: 24, fontSize: '1.2rem', color: '#0f172a' }}>Edit Medication Item</h3>
              {editError && <div style={{ marginBottom: 16, padding: '10px 12px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.86rem' }}>{editError}</div>}
              <form onSubmit={handleUpdateItem}>
                <div style={{ marginBottom: 16 }}>
                  <label style={lbl}>Medication Name</label>
                  <input style={inp} value={editItem.medication_name} onChange={e => setEditItem({ ...editItem, medication_name: e.target.value })} required />
                </div>
                <div className="doc-grid-2" style={{ marginBottom: 16 }}>
                  <div>
                    <label style={lbl}>Dosage</label>
                    <input style={inp} value={editItem.dosage} onChange={e => setEditItem({ ...editItem, dosage: e.target.value })} required />
                  </div>
                  <div>
                    <label style={lbl}>Route</label>
                    <input style={inp} value={editItem.route} onChange={e => setEditItem({ ...editItem, route: e.target.value })} />
                  </div>
                </div>
                <div className="doc-grid-2" style={{ marginBottom: 16 }}>
                  <div>
                    <label style={lbl}>Frequency</label>
                    <input type="number" style={inp} value={editItem.frequency} onChange={e => setEditItem({ ...editItem, frequency: e.target.value })} required />
                  </div>
                  <div>
                    <label style={lbl}>Frequency Unit</label>
                    <select style={inp} value={editItem.frequency_unit} onChange={e => setEditItem({ ...editItem, frequency_unit: e.target.value })}>
                      <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
                    </select>
                  </div>
                </div>
                <div className="doc-grid-2" style={{ marginBottom: 16 }}>
                  <div>
                    <label style={lbl}>Interval Hours (optional)</label>
                    <input type="number" style={inp} value={editItem.interval_hours || ''} onChange={e => setEditItem({ ...editItem, interval_hours: e.target.value ? parseInt(e.target.value) : null })} />
                  </div>
                  <div>
                    <label style={lbl}>Duration</label>
                    <input style={inp} value={editItem.duration} onChange={e => setEditItem({ ...editItem, duration: e.target.value })} required />
                  </div>
                </div>
                <div style={{ marginBottom: 24 }}>
                  <label style={lbl}>Instructions</label>
                  <textarea style={inp} value={editItem.instructions || ''} onChange={e => setEditItem({ ...editItem, instructions: e.target.value })} rows={2}></textarea>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                  <button type="button" className="action-btn outline" onClick={() => setEditItem(null)} disabled={isUpdating}>Cancel</button>
                  <button type="submit" className="action-btn primary" disabled={isUpdating}>{isUpdating ? 'Saving...' : 'Save Changes'}</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </>
    );
  }

  if (!modal && selectedPatientGroup) {
    return (
      <PatientPrescriptionWorkspace
        group={selectedPatientGroup}
        onBack={() => setSelectedPatientId(null)}
        onViewOrder={(id) => openView(id)}
      />
    );
  }

  return (
    <>
      <div className="id-card">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input placeholder="Search patient or medication..." value={search} onChange={e => setSearch(e.target.value)}
              style={{ padding: '10px 14px 10px 38px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', width: '100%', minHeight: 42, boxSizing: 'border-box' }} />
          </div>
        </div>

        <div className="id-table-container">
          <table className="id-table">
            <thead><tr><th>Patient</th><th>Orders &amp; Purpose</th><th>Medications</th><th>Status</th><th>Last Prescribed</th><th>Actions</th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32 }}>Loading...</td></tr>
              ) : groupedPatients.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No prescriptions found</td></tr>
              ) : paginatedRx.map(grp => (
                <tr key={grp.patientId}>
                  <td>
                    <strong>{grp.patientName}</strong>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
                      ID #{grp.patientId}
                      {grp.patient?.patient_type ? ` • ${grp.patient.patient_type.replace('_', ' ')}` : ''}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {grp.inHospitalCount > 0 && <span className="badge active">{grp.inHospitalCount} In-Hospital</span>}
                      {grp.dischargeCount > 0 && <span className="badge discharged">{grp.dischargeCount} Discharge</span>}
                      {grp.outpatientCount > 0 && <span className="badge outpatient">{grp.outpatientCount} Outpatient</span>}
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
                  <td style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    {formatRxDateTime(grp.latestOrder)}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="action-btn outline" onClick={() => setSelectedPatientId(grp.patientId)} title="View Prescriptions">
                        <Eye size={14} style={{ marginRight: 6 }} /> View ({grp.totalOrders})
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={currentPage}
          totalItems={groupedPatients.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          itemName="patients"
        />
      </div>
    </>
  );
}

const lbl = { display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: 4 };
const inp = { width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: '0.9rem', outline: 'none' };
