import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Search, Plus, Pencil, X, UserPlus, Eye, Power, PowerOff } from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import { validatePersonName, validateDateOfBirth, validatePhoneNumber } from '../../utils/validation';

const INITIAL_FORM = {
  first_name: '', last_name: '', date_of_birth: '', gender: 'male',
  civil_status: 'single', contact_number: '', address: ''
};


// Helper function to convert MM/DD/YYYY to YYYY-MM-DD for date input
function formatToDateInput(dateString) {
  if (!dateString) return '';
  if (dateString.includes('-')) return dateString; // Already in YYYY-MM-DD format
  const parts = dateString.split('/');
  if (parts.length === 3) {
    const [month, day, year] = parts;
    if (year && year.length === 4) {
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
  }
  return dateString;
}

export default function PatientRegistration() {
  const navigate = useNavigate();
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [sortOption, setSortOption] = useState('recent-old');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, sortOption]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function fetchPatients() {
    try {
      const { data } = await api.get('/patients', { params: { search } });
      setPatients(data.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  useEffect(() => { fetchPatients(); }, [search]);

  function openEdit(p) {
    setForm({
      first_name: p.first_name, last_name: p.last_name,
      date_of_birth: p.date_of_birth?.split('T')[0] || '',
      gender: p.gender, civil_status: p.civil_status || 'single', contact_number: p.contact_number,
      address: p.address || ''
    });
    setEditId(p.id); setError(''); setModal('edit');
  }

  async function handleSubmit(e) {
    e.preventDefault(); setError('');
    const errMsg =
      validatePersonName(form.first_name, 'First name') ||
      validatePersonName(form.last_name, 'Last name') ||
      validateDateOfBirth(form.date_of_birth, { required: true }) ||
      validatePhoneNumber(form.contact_number, { required: false });
    if (errMsg) {
      setError(errMsg);
      return;
    }

    try {
      await api.put(`/patients/${editId}`, {
        ...form,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        contact_number: (form.contact_number || '').trim(),
        address: (form.address || '').trim(),
      });
      setSuccess('Patient information updated!');
      setModal(null); fetchPatients();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Operation failed.'); }
  }

  async function toggleStatus(id, currentStatus) {
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    try {
      await api.put(`/patients/${id}/status`, { status: newStatus });
      setSuccess(`Patient marked as ${newStatus}!`);
      fetchPatients();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError(err.response?.data?.message || 'Failed to update status.'); }
  }

  const filteredPatients = patients.filter(p => {
    if (statusFilter === 'active' && p.status !== 'active') return false;
    if (statusFilter === 'inactive' && p.status === 'active') return false;
    return true;
  });

  const sortedPatients = [...filteredPatients].sort((a, b) => {
    const dateA = new Date(a.created_at || a.createdAt || 0).getTime();
    const dateB = new Date(b.created_at || b.createdAt || 0).getTime();
    const nameA = `${a.first_name || ''} ${a.last_name || ''}`.toLowerCase();
    const nameB = `${b.first_name || ''} ${b.last_name || ''}`.toLowerCase();
    const idA = a.id || 0;
    const idB = b.id || 0;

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

  const totalItems = sortedPatients.length;
  const paginatedItems = sortedPatients.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <>
      {success && <div style={{ padding: '12px 16px', background: '#dcfce7', color: '#166534', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>{success}</div>}

      <div className="id-card">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              placeholder="Search patients..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ padding: '10px 14px 10px 38px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', width: '100%', minHeight: 42, boxSizing: 'border-box', background: '#fff' }}
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            style={{ padding: '10px 14px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', outline: 'none', background: '#fff', color: '#0f172a', minHeight: 42, flex: '0 1 150px', minWidth: 130, cursor: 'pointer' }}
          >
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
          <select
            value={sortOption}
            onChange={e => setSortOption(e.target.value)}
            style={{ padding: '10px 14px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', outline: 'none', background: '#fff', color: '#0f172a', minHeight: 42, flex: '0 1 180px', minWidth: 140, cursor: 'pointer' }}
          >
            <option value="recent-old">Sort by: Newest First</option>
            <option value="old-recent">Sort by: Oldest First</option>
            <option value="a-z">Sort by: Patient (A-Z)</option>
            <option value="z-a">Sort by: Patient (Z-A)</option>
            <option value="id-asc">Sort by: ID (Low to High)</option>
            <option value="id-desc">Sort by: ID (High to Low)</option>
          </select>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 56, color: '#64748b' }}>
            Loading patients...
          </div>
        ) : sortedPatients.length === 0 ? (
          <div className="id-empty-state">
            <div className="id-empty-icon-wrap">
              <UserPlus size={28} />
            </div>
            <h4 className="id-empty-title">
              {search || statusFilter !== 'all' ? 'No Matching Patients' : 'No Patients Registered'}
            </h4>
            <p className="id-empty-subtitle">
              {search || statusFilter !== 'all'
                ? 'No patient records match your current search query or status filter.'
                : 'Patients registered into the system will be indexed here.'}
            </p>
          </div>
        ) : (
          <div className="id-table-container">
            <table className="id-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Age/DOB</th>
                  <th>Gender</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map(p => (
                <tr key={p.id}>
                  <td><strong>{p.first_name} {p.last_name}</strong></td>
                  <td>{p.age ? `${p.age} yrs` : p.date_of_birth}</td>
                  <td><span className={`badge ${p.gender === 'male' ? 'active' : 'pending'}`}>{p.gender}</span></td>
                  <td>{p.contact_number}</td>
                  <td>
                    <span className={`badge ${p.status === 'active' ? 'active' : 'discharged'}`}>
                      {p.status === 'active' ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button className="action-btn outline" onClick={() => navigate(`/info-desk/patients/${p.id}`)}>
                      <Eye size={14} /> View Record
                    </button>
                    <button
                      className="action-btn outline"
                      onClick={() => toggleStatus(p.id, p.status || 'inactive')}
                      title={p.status === 'active' ? "Mark Inactive" : "Mark Active"}
                    >
                      {p.status === 'active' ? <PowerOff size={14} color="#dc2626" /> : <Power size={14} color="#16a34a" />}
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
            itemName="patients"
          />
        </div>
      )}
      </div>

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 600 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Edit Patient</h3>
                <p className="modal-subtitle">Update patient demographic and contact details.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>
            <form className="modal-form" onSubmit={handleSubmit}>
              <div className="modal-body">
                {error && <div className="modal-alert-error">{error}</div>}
                <div className="modal-form-row">
                  <div className="modal-form-group"><label>First Name *</label><input value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} required /></div>
                  <div className="modal-form-group"><label>Last Name *</label><input value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} required /></div>
                  <div className="modal-form-group"><label>Date of Birth *</label>
                    <input
                      type="date"
                      max={new Date().toISOString().split('T')[0]}
                      value={form.date_of_birth || ''}
                      onChange={e => setForm({ ...form, date_of_birth: e.target.value })}
                    />
                  </div>
                  <div className="modal-form-group"><label>Gender *</label>
                    <select value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value })}>
                      <option value="male">Male</option><option value="female">Female</option>
                    </select>
                  </div>
                  <div className="modal-form-group"><label>Civil Status *</label>
                    <select value={form.civil_status} onChange={e => setForm({ ...form, civil_status: e.target.value })}>
                      <option value="single">Single</option><option value="married">Married</option><option value="divorced">Divorced</option><option value="widowed">Widowed</option>
                    </select></div>
                  <div className="modal-form-group"><label>Contact Number</label><input value={form.contact_number} onChange={e => setForm({ ...form, contact_number: e.target.value })} /></div>
                </div>
                <div className="modal-form-group"><label>Address</label><input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></div>
              </div>
              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn-primary">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

const lbl = { display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--label-color, #475569)', marginBottom: 6 };
const inp = { width: '100%', padding: '10px 14px', border: '1px solid var(--input-border, #e2e8f0)', borderRadius: 8, fontSize: '0.9rem', boxSizing: 'border-box', background: 'var(--input-bg, #fff)', color: 'var(--text-main, #0f172a)' };
