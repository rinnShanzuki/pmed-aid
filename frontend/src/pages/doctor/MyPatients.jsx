import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Search, Eye } from 'lucide-react';
import Pagination from '../../components/common/Pagination';

export default function MyPatients() {
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/patients', { params: { search, include_inactive: includeInactive } })
      .then(({ data }) => setPatients(data.data || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [search, includeInactive]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, includeInactive]);

  const paginatedPatients = patients.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="id-card">
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input placeholder="Search patients..." value={search} onChange={e => setSearch(e.target.value)}
            style={{ padding: '10px 14px 10px 38px', border: '1px solid var(--admin-card-border, #e2e8f0)', borderRadius: 8, fontSize: '0.92rem', width: '100%', minHeight: 42, boxSizing: 'border-box', background: 'var(--search-box-bg, #f8fafc)', color: 'var(--admin-text, #1e293b)' }} />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem', color: 'var(--admin-text-muted, #64748b)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={e => setIncludeInactive(e.target.checked)}
            style={{ cursor: 'pointer' }}
          />
          Include Inactive/Archived Patients
        </label>
      </div>
      <div className="id-table-container">
        <table className="id-table">
          <thead><tr><th>Name</th><th>DOB</th><th>Gender</th><th>Contact</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32 }}>Loading...</td></tr>
            ) : patients.length === 0 ? (
              <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32, color: 'var(--admin-text-muted, #94a3b8)' }}>No patients found.</td></tr>
            ) : paginatedPatients.map(p => {
              const statusLabel = p.patient_type === 'admitted' ? 'Admitted'
                : p.patient_type === 'pending_admission' ? 'Pending Admission'
                : p.patient_type === 'outpatient' ? 'Outpatient'
                : p.patient_type === 'discharged' ? 'Discharged'
                : 'Registered';
              const statusTone = p.patient_type === 'admitted' ? 'active'
                : p.patient_type === 'pending_admission' ? 'pending'
                : 'completed';
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.first_name} {p.last_name}</strong>
                  </td>
                  <td style={{ fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)' }}>{p.date_of_birth ? new Date(p.date_of_birth).toLocaleDateString() : '—'}</td>
                  <td style={{ textTransform: 'capitalize' }}>{p.gender || '—'}</td>
                  <td>{p.contact_number || '—'}</td>
                  <td>
                    <span className={`badge ${statusTone}`}>{statusLabel}</span>
                    {p.status === 'inactive' && <span className="badge danger" style={{ marginLeft: 6 }}>Archived</span>}
                  </td>
                  <td>
                    <button className="action-btn outline" onClick={() => navigate(`/doctor/patients/${p.id}`)}>
                      <Eye size={14} /> View Record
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
        totalItems={patients.length}
        itemsPerPage={itemsPerPage}
        onPageChange={setCurrentPage}
        itemName="patients"
      />
    </div>
  );
}
