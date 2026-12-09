import { useState, useEffect } from 'react';
import api from '../../services/api';
import { Search, Plus, Pencil, Trash2, X, Users as UsersIcon } from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import { validateEmail, validatePassword, validatePersonName } from '../../utils/validation';
import { NurseRoleBadges } from '../../components/nurse/NurseRolePicker';

const ROLE_COLORS = {
  admin: '#7c3aed',
  doctor: '#16a34a',
  nurse: '#ea580c',
  info_desk: '#0284c7',
  pharmacy: '#b45309'
};

const DOCTOR_DEPARTMENTS = ['Inpatient / Admission'];

function normalizeDoctorDepartment(dept) {
  const d = String(dept || '').toLowerCase();
  if (!d) return '';
  if (d.includes('inpatient') || d.includes('ward') || d.includes('er') || d.includes('admission')) {
    return 'Inpatient / Admission';
  }
  return '';
}

const INITIAL_FORM = {
  first_name: '', last_name: '', email: '', password: '', role: 'doctor', department: '', is_active: true
};

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;
  const [modal, setModal] = useState(null); // null | 'add' | 'edit'
  const [form, setForm] = useState(INITIAL_FORM);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function fetchUsers() {
    try {
      const params = { search };
      if (!showInactive) params.is_active = 'true';
      if (activeTab !== 'all') params.role = activeTab;
      const { data } = await api.get('/users', { params });
      const staffOnly = data.data.filter(u => u.role !== 'patient');
      setUsers(staffOnly);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchUsers(); }, [search, showInactive, activeTab]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, showInactive, activeTab]);

  function openAdd() {
    setForm(INITIAL_FORM);
    setEditId(null);
    setError('');
    setModal('add');
  }

  function openEdit(user) {
    setForm({
      first_name: user.first_name,
      last_name: user.last_name,
      email: user.email,
      password: '',
      role: user.role,
      department: user.role === 'doctor' ? normalizeDoctorDepartment(user.department) : (user.department || 'General'),
      is_active: user.is_active,
    });
    setEditId(user.id);
    setError('');
    setModal('edit');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const fnErr = validatePersonName(form.first_name, 'First Name');
    if (fnErr) { setError(fnErr); return; }
    const lnErr = validatePersonName(form.last_name, 'Last Name');
    if (lnErr) { setError(lnErr); return; }
    const emailErr = validateEmail(form.email, { requireStaffDomain: true });
    if (emailErr) { setError(emailErr); return; }
    const pwErr = validatePassword(form.password, { required: modal === 'add', minLength: 6 });
    if (pwErr) { setError(pwErr); return; }
    if (form.role === 'doctor' && !DOCTOR_DEPARTMENTS.includes(form.department)) {
      setError('Please select a doctor assignment (Inpatient / Admission).');
      return;
    }

    try {
      const payload = {
        ...form,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim().toLowerCase(),
        department: form.role === 'doctor' ? form.department : 'General',
      };
      if (modal === 'add') {
        await api.post('/users', payload);
        setSuccess('User created successfully!');
      } else {
        if (!payload.password) delete payload.password;
        await api.put(`/users/${editId}`, payload);
        setSuccess('User updated successfully!');
      }
      setModal(null);
      fetchUsers();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Operation failed.');
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Are you sure you want to deactivate this user?')) return;
    try {
      await api.delete(`/users/${id}`);
      setSuccess('User deactivated.');
      fetchUsers();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to deactivate user.');
    }
  }

  function getInitials(u) {
    return `${u.first_name?.[0] || ''}${u.last_name?.[0] || ''}`.toUpperCase();
  }

  const totalItems = users.length;
  const paginatedUsers = users.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <>
      {success && <div className="admin-alert admin-alert-success">{success}</div>}

      <div className="admin-table-card">
        <div className="table-header">
          <div className="table-tabs" style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {['All', 'Admin', 'Doctor', 'Nurse', 'Info Desk', 'Pharmacy'].map(tab => {
              const value = tab.toLowerCase().replace(' ', '_');
              const isActive = activeTab === value;
              return (
                <button
                  key={value}
                  onClick={() => { setActiveTab(value); setCurrentPage(1); }}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    background: isActive ? 'var(--admin-sidebar-active, #eff6ff)' : 'transparent',
                    color: isActive ? 'var(--admin-accent, #3b82f6)' : 'var(--admin-text-muted, #64748b)',
                    fontWeight: isActive ? 600 : 500,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {tab}
                </button>
              )
            })}
          </div>
          <div className="table-header-actions">
            <div className="table-search">
              <Search />
              <input
                placeholder="Search users..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: '#64748b', cursor: 'pointer' }}>
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
              Show Inactive
            </label>
            <button className="btn-add" onClick={openAdd}>
              <Plus size={16} /> Add User
            </button>
          </div>
        </div>

        <table className="admin-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Status</th>
              <th>Joined</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" style={{ textAlign: 'center', padding: 32 }}>Loading...</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan="5" style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No users found</td></tr>
            ) : (
              paginatedUsers.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="user-cell">
                      <div className="user-avatar-sm" style={{ background: ROLE_COLORS[u.role] || '#3b82f6' }}>
                        {getInitials(u)}
                      </div>
                      <div className="user-cell-info">
                        <span className="user-cell-name">{u.first_name} {u.last_name}</span>
                        <span className="user-cell-email">{u.email}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`badge badge-${u.role}`}>{u.role?.replace('_', ' ')}</span>
                    {u.role === 'doctor' && normalizeDoctorDepartment(u.department) && (
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
                        Admission / Ward
                      </div>
                    )}
                    {u.role === 'nurse' && (
                      <div style={{ marginTop: 4 }}>
                        <NurseRoleBadges roles={u.staff_position} emptyLabel="Off Duty" />
                      </div>
                    )}
                  </td>
                  <td><span className={`badge badge-${u.is_active ? 'active' : 'inactive'}`}>{u.is_active ? 'Active' : 'Inactive'}</span></td>
                  <td style={{ fontSize: '0.82rem', color: '#64748b' }}>{new Date(u.createdAt || u.created_at).toLocaleDateString()}</td>
                  <td>
                    <div className="action-btns">
                      <button className="btn-action" title="Edit" onClick={() => openEdit(u)}><Pencil /></button>
                      <button className="btn-action btn-danger" title="Deactivate" onClick={() => handleDelete(u.id)}><Trash2 /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <Pagination
          currentPage={currentPage}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          itemName="users"
        />
      </div>

      {/* ── Modal ── */}
      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{modal === 'add' ? 'Add New User' : 'Edit User'}</h3>
              <button className="modal-close" onClick={() => setModal(null)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {error && <div className="admin-alert admin-alert-error">{error}</div>}
                <div className="modal-form">
                  <div className="modal-form-row">
                    <div className="modal-form-group">
                      <label>First Name</label>
                      <input
                        placeholder="e.g. Maria"
                        value={form.first_name}
                        onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="modal-form-group">
                      <label>Last Name</label>
                      <input
                        placeholder="e.g. Santos"
                        value={form.last_name}
                        onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="modal-form-group">
                    <label>Email</label>
                    <input
                      type="email"
                      placeholder="Must end with @pmed-aid.com (e.g. maria.santos@pmed-aid.com)"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="modal-form-group">
                    <label>{modal === 'edit' ? 'New Password (leave blank to keep)' : 'Password'}</label>
                    <input
                      type="password"
                      placeholder={modal === 'edit' ? 'Leave blank to keep current password' : 'Enter password (min. 6 characters)'}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      {...(modal === 'add' ? { required: true } : {})}
                    />
                  </div>
                  <div className="modal-form-row">
                    <div className="modal-form-group">
                      <label>Role</label>
                      <select
                        value={form.role}
                        onChange={(e) => {
                          const nextRole = e.target.value;
                          setForm({
                            ...form,
                            role: nextRole,
                            department: nextRole === 'doctor' ? normalizeDoctorDepartment(form.department) : 'General',
                          });
                        }}
                      >
                        <option value="admin">Admin</option>
                        <option value="doctor">Doctor</option>
                        <option value="nurse">Nurse</option>
                        <option value="info_desk">Information Desk</option>
                        <option value="pharmacy">Pharmacy</option>
                      </select>
                    </div>
                    <div className="modal-form-group">
                      <label>Status</label>
                      <select value={form.is_active ? 'active' : 'inactive'} onChange={(e) => setForm({ ...form, is_active: e.target.value === 'active' })}>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>
                  </div>
                  {form.role === 'doctor' && (
                    <div className="modal-form-group">
                      <label>Doctor Assignment *</label>
                      <select
                        value={form.department}
                        onChange={(e) => setForm({ ...form, department: e.target.value })}
                        required
                      >
                        <option value="">Select doctor assignment</option>
                        <option value="Inpatient / Admission">Admission (ER / Inpatient Ward)</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="btn-save">{modal === 'add' ? 'Create User' : 'Save Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
