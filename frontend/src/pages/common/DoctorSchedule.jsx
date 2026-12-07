import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import {
  CalendarDays, UserCheck, RefreshCw, Plus, Trash2, X,
  AlertTriangle, CheckCircle2, Clock
} from 'lucide-react';

function getTodayYmd() {
  const now = new Date();
  const manila = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
  const y = manila.getFullYear();
  const m = String(manila.getMonth() + 1).padStart(2, '0');
  const d = String(manila.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysYmd(ymd, days) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function DoctorSchedule() {
  const [schedules, setSchedules] = useState([]);
  const [todayInfo, setTodayInfo] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // 'add' | 'reliever'
  const [selectedSchedule, setSelectedSchedule] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const todayYmd = getTodayYmd();
  const [rangeStart, setRangeStart] = useState(todayYmd);
  const [rangeEnd, setRangeEnd] = useState(addDaysYmd(todayYmd, 13));

  const [form, setForm] = useState({
    mode: 'week', // 'single' | 'week'
    schedule_date: todayYmd,
    start_date: todayYmd,
    end_date: addDaysYmd(todayYmd, 6),
    doctor_id: '',
    shift_type: '24_hour',
    notes: '',
  });

  const [relieverForm, setRelieverForm] = useState({
    reliever_doctor_id: '',
    notes: '',
  });

  const fetchAll = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [schedRes, todayRes, docRes] = await Promise.all([
        api.get('/doctor-schedules', { params: { start_date: rangeStart, end_date: rangeEnd } }),
        api.get('/doctor-schedules/today'),
        api.get('/users', { params: { role: 'doctor', is_active: 'true' } }),
      ]);
      setSchedules(schedRes.data?.data || []);
      setTodayInfo(todayRes.data?.data || null);

      const allDocs = docRes.data?.data || [];
      const activeInpatientDocs = allDocs.filter((d) => {
        const dept = (d.department || '').toLowerCase();
        return !(dept.includes('opd') && !dept.includes('admin'));
      });
      setDoctors(activeInpatientDocs.length > 0 ? activeInpatientDocs : allDocs);
    } catch (err) {
      console.error('Failed to load doctor schedules:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [rangeStart, rangeEnd]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  usePortalSync(['doctor_schedule:updated'], () => {
    fetchAll(true);
  });

  function openAddModal(presetDate = todayYmd, mode = 'week') {
    setForm({
      mode,
      schedule_date: presetDate,
      start_date: presetDate,
      end_date: addDaysYmd(presetDate, 6),
      doctor_id: doctors[0]?.id || '',
      shift_type: '24_hour',
      notes: '',
    });
    setError('');
    setModal('add');
  }

  function openRelieverModal(sched) {
    setSelectedSchedule(sched);
    const otherDoc = doctors.find((d) => String(d.id) !== String(sched.doctor_id));
    setRelieverForm({
      reliever_doctor_id: otherDoc?.id || '',
      notes: `Reliever assigned for ${sched.schedule_date}`,
    });
    setError('');
    setModal('reliever');
  }

  async function handleSaveSchedule(e) {
    e.preventDefault();
    if (!form.doctor_id) {
      setError('Please select a duty doctor.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const payload =
        form.mode === 'week'
          ? {
              start_date: form.start_date,
              end_date: form.end_date,
              doctor_id: form.doctor_id,
              shift_type: form.shift_type,
              notes: form.notes || null,
            }
          : {
              schedule_date: form.schedule_date,
              doctor_id: form.doctor_id,
              shift_type: form.shift_type,
              notes: form.notes || null,
            };
      await api.post('/doctor-schedules', payload);
      setSuccess('Admission doctor duty schedule saved.');
      setModal(null);
      fetchAll(true);
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save schedule.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAssignReliever(e) {
    e.preventDefault();
    if (!relieverForm.reliever_doctor_id || !selectedSchedule) {
      setError('Please select a reliever doctor.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.put(`/doctor-schedules/${selectedSchedule.id}/reliever`, relieverForm);
      setSuccess(`Reliever doctor assigned for ${selectedSchedule.schedule_date}.`);
      setModal(null);
      fetchAll(true);
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign reliever.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Remove this duty schedule entry?')) return;
    try {
      await api.delete(`/doctor-schedules/${id}`);
      setSuccess('Schedule entry removed.');
      fetchAll(true);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete schedule entry.');
    }
  }

  const todayPrimary = todayInfo?.primaryDoctor;
  const todaySchedObj = todayInfo?.schedules?.[0];

  return (
    <div className="admin-page-container">
      {success && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.3)', color: '#16a34a', borderRadius: 10, marginBottom: 18, fontWeight: 600 }}>
          <CheckCircle2 size={18} /> {success}
        </div>
      )}

      {/* ── Today's Active Duty Doctor Banner ── */}
      <div
        className="id-card"
        style={{
          marginBottom: 20,
          borderLeft: `4px solid ${todayPrimary ? '#10b981' : '#f59e0b'}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: todayPrimary ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
              color: todayPrimary ? '#10b981' : '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {todayPrimary ? <UserCheck size={24} /> : <AlertTriangle size={24} />}
          </div>
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--admin-text-muted, #64748b)' }}>
              Today&apos;s Admission &amp; Ward Duty Doctor ({todayInfo?.date || todayYmd})
            </div>
            {todayPrimary ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                <span style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--admin-text, #0f172a)' }}>
                  {todayPrimary.first_name?.startsWith('Dr.') ? '' : 'Dr. '}
                  {todayPrimary.first_name} {todayPrimary.last_name}
                </span>
                <span className="badge active">
                  {todaySchedObj?.shift_type === '24_hour' ? '24-Hour ER & Ward Duty' : todaySchedObj?.shift_type}
                </span>
                {todaySchedObj?.is_reliever && (
                  <span className="badge warning">
                    Reliever {todaySchedObj.relievedDoctor ? `(for Dr. ${todaySchedObj.relievedDoctor.last_name})` : ''}
                  </span>
                )}
              </div>
            ) : (
              <div style={{ fontSize: '0.96rem', fontWeight: 600, color: '#d97706', marginTop: 4 }}>
                No admission doctor scheduled for today yet. Set today&apos;s duty doctor below.
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {todaySchedObj && (
            <button
              type="button"
              className="action-btn outline"
              onClick={() => openRelieverModal(todaySchedObj)}
              style={{ gap: 6 }}
            >
              <RefreshCw size={15} /> Swap / Assign Reliever
            </button>
          )}
          <button
            type="button"
            className="action-btn primary"
            onClick={() => openAddModal(todayYmd, todayPrimary ? 'week' : 'single')}
            style={{ background: '#2563eb', gap: 6 }}
          >
            <Plus size={16} /> {todayPrimary ? 'Schedule Rotation' : "Set Today's Doctor"}
          </button>
        </div>
      </div>

      {/* ── Roster Table Card ── */}
      <div className="admin-table-card">
        <div className="admin-table-controls" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={18} color="#3b82f6" />
            <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Duty Roster Schedule</h3>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.82rem', color: '#64748b' }}>From:</label>
            <input
              type="date"
              value={rangeStart}
              onChange={(e) => setRangeStart(e.target.value)}
              className="table-select"
            />
            <label style={{ fontSize: '0.82rem', color: '#64748b' }}>To:</label>
            <input
              type="date"
              value={rangeEnd}
              onChange={(e) => setRangeEnd(e.target.value)}
              className="table-select"
            />
            <button type="button" className="btn-add" onClick={() => openAddModal(todayYmd, 'week')}>
              <Plus size={16} /> Assign Duty
            </button>
          </div>
        </div>

        <div className="admin-table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Assigned Doctor</th>
                <th>Shift Coverage</th>
                <th>Duty Status</th>
                <th>Notes</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: 36 }}>Loading duty schedule...</td></tr>
              ) : schedules.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>
                    No duty doctor schedules found in this date range. Click &quot;Assign Duty&quot; to set up a 1-week or daily roster.
                  </td>
                </tr>
              ) : (
                schedules.map((s) => {
                  const isToday = s.schedule_date === todayYmd;
                  return (
                    <tr key={s.id} style={isToday ? { background: 'rgba(16, 185, 129, 0.06)' } : undefined}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--admin-text, #0f172a)' }}>
                          {new Date(`${s.schedule_date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                        </div>
                        {isToday && (
                          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#10b981' }}>● TODAY</span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {s.doctor?.first_name?.startsWith('Dr.') ? '' : 'Dr. '}
                          {s.doctor?.first_name} {s.doctor?.last_name}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                          {s.doctor?.department || 'ER / Inpatient Ward'}
                        </div>
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.84rem' }}>
                          <Clock size={14} color="#3b82f6" />
                          {s.shift_type === '24_hour' ? '24-Hour (ER & Ward)' : s.shift_type}
                        </span>
                      </td>
                      <td>
                        {s.is_reliever ? (
                          <span className="badge warning">
                            Reliever {s.relievedDoctor ? `(for Dr. ${s.relievedDoctor.last_name})` : ''}
                          </span>
                        ) : (
                          <span className="badge active">Primary Duty</span>
                        )}
                      </td>
                      <td style={{ fontSize: '0.84rem', color: '#64748b' }}>{s.notes || '—'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 8 }}>
                          <button
                            type="button"
                            className="action-btn outline"
                            style={{ fontSize: '0.76rem', padding: '4px 10px' }}
                            onClick={() => openRelieverModal(s)}
                            title="Assign Reliever Doctor"
                          >
                            <RefreshCw size={13} /> Reliever
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn delete"
                            onClick={() => handleDelete(s.id)}
                            title="Delete Schedule"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Assign Duty Modal ── */}
      {modal === 'add' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Schedule Admission Duty Doctor</h3>
                <p className="modal-subtitle">Set a single day or 1-week (24-hour) GP rotation covering ER &amp; Ward.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <form className="modal-form" onSubmit={handleSaveSchedule}>
              <div className="modal-body">
                {error && <div className="modal-alert-error">{error}</div>}

                <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, mode: 'week' })}
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: `1px solid ${form.mode === 'week' ? '#3b82f6' : 'var(--admin-card-border, #cbd5e1)'}`,
                      background: form.mode === 'week' ? 'rgba(59, 130, 246, 0.12)' : 'transparent',
                      color: form.mode === 'week' ? '#3b82f6' : 'var(--admin-text-muted, #64748b)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    1-Week / Date Range
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, mode: 'single' })}
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: `1px solid ${form.mode === 'single' ? '#3b82f6' : 'var(--admin-card-border, #cbd5e1)'}`,
                      background: form.mode === 'single' ? 'rgba(59, 130, 246, 0.12)' : 'transparent',
                      color: form.mode === 'single' ? '#3b82f6' : 'var(--admin-text-muted, #64748b)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Single Day
                  </button>
                </div>

                {form.mode === 'week' ? (
                  <div className="modal-form-row">
                    <div className="modal-form-group">
                      <label>Start Date *</label>
                      <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
                    </div>
                    <div className="modal-form-group">
                      <label>End Date *</label>
                      <input type="date" value={form.end_date} min={form.start_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required />
                    </div>
                  </div>
                ) : (
                  <div className="modal-form-group">
                    <label>Duty Date *</label>
                    <input type="date" value={form.schedule_date} onChange={(e) => setForm({ ...form, schedule_date: e.target.value })} required />
                  </div>
                )}

                <div className="modal-form-group">
                  <label>Duty Admission Doctor *</label>
                  <select value={form.doctor_id} onChange={(e) => setForm({ ...form, doctor_id: e.target.value })} required>
                    <option value="">Select doctor</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.first_name?.startsWith('Dr.') ? '' : 'Dr. '}
                        {d.first_name} {d.last_name} ({d.department || 'Inpatient / ER'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="modal-form-group">
                  <label>Shift Coverage</label>
                  <select value={form.shift_type} onChange={(e) => setForm({ ...form, shift_type: e.target.value })}>
                    <option value="24_hour">24-Hour Duty (ER &amp; Ward)</option>
                    <option value="day">Day Duty</option>
                    <option value="night">Night Duty</option>
                  </select>
                </div>

                <div className="modal-form-group">
                  <label>Notes (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Week 1 GP Duty Rotation"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Assign Reliever Modal ── */}
      {modal === 'reliever' && selectedSchedule && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Assign Reliever Doctor</h3>
                <p className="modal-subtitle">
                  Replacing Dr. {selectedSchedule.doctor?.first_name} {selectedSchedule.doctor?.last_name} on {selectedSchedule.schedule_date}
                </p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <form className="modal-form" onSubmit={handleAssignReliever}>
              <div className="modal-body">
                {error && <div className="modal-alert-error">{error}</div>}
                <div className="modal-form-group">
                  <label>Reliever Doctor *</label>
                  <select
                    value={relieverForm.reliever_doctor_id}
                    onChange={(e) => setRelieverForm({ ...relieverForm, reliever_doctor_id: e.target.value })}
                    required
                  >
                    <option value="">Select reliever doctor</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.first_name?.startsWith('Dr.') ? '' : 'Dr. '}
                        {d.first_name} {d.last_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="modal-form-group">
                  <label>Reason / Endorsement Note</label>
                  <input
                    type="text"
                    placeholder="e.g. Covering duty for Dr. Gonzales"
                    value={relieverForm.notes}
                    onChange={(e) => setRelieverForm({ ...relieverForm, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn-primary" disabled={submitting}>
                  {submitting ? 'Updating...' : 'Confirm Reliever'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
