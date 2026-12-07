import { useState, useEffect } from 'react';
import api from '../../services/api';
import { QrCode, RefreshCw, Search, Eye, X } from 'lucide-react';
import Pagination from '../../components/common/Pagination';

export default function QrCodeManagement() {
  const [qrCodes, setQrCodes] = useState([]);
  const [patients, setPatients] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // 'generate' | 'view'
  const [form, setForm] = useState({ patient_id: '', admission_id: '', type: 'discharge' });
  const [viewData, setViewData] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  async function fetchQrCodes() {
    try {
      const { data } = await api.get('/info-desk/qr-codes');
      setQrCodes(data.data || []);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  async function fetchDropdowns() {
    try {
      const [pRes, aRes] = await Promise.all([
        api.get('/patients'),
        api.get('/admissions')
      ]);
      setPatients(pRes.data.data);
      setAdmissions(aRes.data.data);
    } catch (err) { console.error(err); }
  }

  useEffect(() => { fetchQrCodes(); fetchDropdowns(); }, []);

  function onPatientChange(patientId) {
    setForm(f => ({ ...f, patient_id: patientId, admission_id: '' }));
  }

  const patientAdmissions = admissions.filter(a => String(a.patient_id) === String(form.patient_id));

  async function handleGenerate(e) {
    e.preventDefault(); setError('');
    if (!form.patient_id) {
      setError('Please select a patient.');
      return;
    }
    if (!['discharge', 'in_hospital'].includes(form.type)) {
      setError('Please select a valid QR code type.');
      return;
    }
    try {
      const { data } = await api.post('/qr-codes/generate', form);
      setSuccess('QR Code generated successfully!');
      setModal(null); fetchQrCodes();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to generate QR code.'); }
  }

  const filtered = qrCodes.filter(qr => {
    if (!search) return true;
    const name = `${qr.patient?.first_name} ${qr.patient?.last_name}`.toLowerCase();
    return name.includes(search.toLowerCase());
  });

  const totalItems = filtered.length;
  const paginatedItems = filtered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <>
      {success && <div style={{ padding: '12px 16px', background: '#dcfce7', color: '#166534', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>{success}</div>}

      <div className="id-card">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input placeholder="Search patient..." value={search} onChange={e => setSearch(e.target.value)}
              style={{ padding: '10px 14px 10px 38px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', width: '100%', minHeight: 42, boxSizing: 'border-box' }} />
          </div>
          <button className="action-btn primary" onClick={() => { setForm({ patient_id: '', admission_id: '', type: 'discharge' }); setError(''); setModal('generate'); }} style={{ minHeight: 42 }}>
            <QrCode size={16} /> Generate QR
          </button>
        </div>

        <div className="id-table-container">
          <table className="id-table">
            <thead><tr><th>Patient</th><th>Code</th><th>Type</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32 }}>Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No QR codes found. Generate one using the button above.</td></tr>
              ) : paginatedItems.map(qr => (
                <tr key={qr.id}>
                  <td><strong>{qr.patient?.first_name} {qr.patient?.last_name}</strong></td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{qr.code?.substring(0, 12)}...</td>
                  <td><span className={`badge ${qr.type === 'discharge' ? 'discharged' : 'active'}`}>{qr.type?.replace('_', ' ')}</span></td>
                  <td><span className={`badge ${qr.status}`}>{qr.status}</span></td>
                  <td style={{ fontSize: '0.85rem', color: '#64748b' }}>{new Date(qr.created_at || qr.createdAt).toLocaleDateString()}</td>
                  <td>
                    <button className="action-btn outline" onClick={() => { setViewData(qr); setModal('view'); }}><Eye size={14} /> View</button>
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
            itemName="QR codes"
          />
        </div>
      </div>

      {/* Generate Modal */}
      {modal === 'generate' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 500 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Generate QR Code</h3>
                <p className="modal-subtitle">Create a patient identification or discharge QR code.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal"><X size={20} /></button>
            </div>
            <form className="modal-form" onSubmit={handleGenerate}>
              <div className="modal-body">
                {error && <div className="modal-alert-error">{error}</div>}
                <div className="modal-form-group"><label>Patient *</label>
                  <select value={form.patient_id} onChange={e => onPatientChange(e.target.value)} required>
                    <option value="">Select Patient</option>
                    {patients.map(p => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}
                  </select></div>
                <div className="modal-form-group"><label>Admission</label>
                  <select value={form.admission_id} onChange={e => setForm({...form, admission_id: e.target.value})}>
                    <option value="">Select Admission (Optional)</option>
                    {patientAdmissions.map(a => <option key={a.id} value={a.id}>#{a.id} — {new Date(a.admission_date).toLocaleDateString()} ({a.status})</option>)}
                  </select></div>
                <div className="modal-form-group"><label>QR Type</label>
                  <select value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                    <option value="discharge">Discharge</option><option value="in_hospital">In Hospital</option>
                  </select></div>
              </div>
              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn-primary">Generate QR Code</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Modal */}
      {modal === 'view' && viewData && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 500 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>QR Code Details</h3>
                <p className="modal-subtitle">{viewData.patient?.first_name} {viewData.patient?.last_name}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal"><X size={20} /></button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center' }}>
              <div style={{ background: '#ffffff', borderRadius: 16, padding: 28, margin: '0 auto', border: '1px solid rgba(148,163,184,0.28)', display: 'inline-block' }}>
                <QrCode size={120} style={{ color: '#0f172a', margin: '0 auto' }} />
                <p style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: '#475569', marginTop: 12, marginBottom: 0, wordBreak: 'break-all' }}>{viewData.code}</p>
              </div>
              <div style={{ textAlign: 'left', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <p style={{ margin: 0 }}><strong>Patient:</strong> {viewData.patient?.first_name} {viewData.patient?.last_name}</p>
                <p style={{ margin: 0 }}><strong>Type:</strong> {viewData.type?.replace('_', ' ')}</p>
                <p style={{ margin: 0 }}><strong>Status:</strong> <span className={`badge ${viewData.status}`}>{viewData.status}</span></p>
                <p style={{ margin: 0 }}><strong>Bound:</strong> {viewData.boundUser ? viewData.boundUser.email : 'Not yet'}</p>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const lbl = { display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--label-color, #475569)', marginBottom: 6 };
const inp = { width: '100%', padding: '10px 14px', border: '1px solid var(--input-border, #e2e8f0)', borderRadius: 8, fontSize: '0.9rem', boxSizing: 'border-box', background: 'var(--input-bg, #fff)', color: 'var(--text-main, #0f172a)' };
const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const modalBox = { background: 'var(--modal-bg, #fff)', color: 'var(--text-main, #0f172a)', borderRadius: 16, width: '100%', maxWidth: 540, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--modal-border, rgba(226, 232, 240, 0.8))', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)' };
