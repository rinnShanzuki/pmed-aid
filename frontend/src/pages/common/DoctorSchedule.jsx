import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import { useAuth } from '../../hooks/useAuth';
import {
  CalendarDays, Stethoscope, RefreshCw, Plus, Trash2, X,
  CheckCircle2, Clock, Power, Info, Timer
} from 'lucide-react';
import { getManilaShiftCountdown } from '../../utils/nurseRole';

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

function doctorName(doc) {
  if (!doc) return '—';
  return `${doc.first_name?.startsWith('Dr.') ? '' : 'Dr. '}${doc.first_name || ''} ${doc.last_name || ''}`.trim();
}

function shiftLabel(shift) {
  if (shift === '24_hour') return '24-Hour (ER & Ward)';
  if (shift === 'day') return 'Day Duty';
  if (shift === 'night') return 'Night Duty';
  return shift;
}

function StatusBadge({ schedule }) {
  if (schedule.status === 'active') return <span className="badge active">On Duty</span>;
  if (schedule.status === 'relieved') return <span className="badge warning">Relieved</span>;
  return <span className="badge pending">Scheduled</span>;
}

/**
 * Doctor Duty Roster.
 * - Admin / Info Desk / Nurse: read-only view of which doctors are available.
 * - Doctor: sets and activates their OWN duty schedule here (Doctor portal).
 */
export default function DoctorSchedule() {
  const { user } = useAuth();
  const isDoctor = user?.role === 'doctor';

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
    shift_type: '24_hour',
    notes: '',
  });

  const [relieverForm, setRelieverForm] = useState({ reliever_doctor_id: '', notes: '' });
  const [shiftClock, setShiftClock] = useState(() => getManilaShiftCountdown());

  useEffect(() => {
    const id = setInterval(() => {
      setShiftClock(getManilaShiftCountdown());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const fetchAll = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const requests = [
        api.get('/doctor-schedules', { params: { start_date: rangeStart, end_date: rangeEnd } }),
        api.get('/doctor-schedules/today'),
      ];
      if (isDoctor) requests.push(api.get('/doctor-schedules/doctors'));
      const [schedRes, todayRes, docRes] = await Promise.all(requests);
      setSchedules((schedRes.data?.data || []).filter((s) => s.status !== 'cancelled'));
      setTodayInfo(todayRes.data?.data || null);
      if (docRes) setDoctors(docRes.data?.data || []);
    } catch (err) {
      console.error('Failed to load doctor schedules:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [rangeStart, rangeEnd, isDoctor]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  usePortalSync(['doctor_schedule:updated'], () => {
    fetchAll(true);
  });

  function flash(msg) {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 3500);
  }

  function openAddModal(presetDate = todayYmd, mode = 'week') {
    setForm({
      mode,
      schedule_date: presetDate,
      start_date: presetDate,
      end_date: addDaysYmd(presetDate, 6),
      shift_type: '24_hour',
      notes: '',
    });
    setError('');
    setModal('add');
  }

  function openRelieverModal(sched) {
    setSelectedSchedule(sched);
    const otherDoc = doctors.find((d) => String(d.id) !== String(user?.id));
    setRelieverForm({
      reliever_doctor_id: otherDoc?.id || '',
      notes: `Reliever assigned for ${sched.schedule_date}`,
    });
    setError('');
    setModal('reliever');
  }

  async function handleSaveSchedule(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const payload =
        form.mode === 'week'
          ? { start_date: form.start_date, end_date: form.end_date, shift_type: form.shift_type, notes: form.notes || null }
          : { schedule_date: form.schedule_date, shift_type: form.shift_type, notes: form.notes || null };
      await api.post('/doctor-schedules', payload);
      flash('Your duty schedule has been saved. Activate it on the day you start duty.');
      setModal(null);
      fetchAll(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save schedule.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActivateToday() {
    try {
      const res = await api.post('/doctor-schedules/activate-today', {});
      flash(res.data?.message || 'You are now on duty for today.');
      fetchAll(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to activate duty.');
    }
  }

  async function handleSetStatus(sched, status) {
    try {
      const res = await api.put(`/doctor-schedules/${sched.id}/status`, { status });
      flash(res.data?.message || 'Duty status updated.');
      fetchAll(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update duty status.');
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
      flash(`Duty on ${selectedSchedule.schedule_date} handed over to the reliever doctor.`);
      setModal(null);
      fetchAll(true);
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
      flash('Schedule entry removed.');
      fetchAll(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete schedule entry.');
    }
  }

  const todaySchedules = todayInfo?.schedules || [];
  const onDutyToday = todaySchedules.filter((s) => s.status === 'active');
  const scheduledToday = todaySchedules.filter((s) => s.status !== 'active');
  const myToday = todaySchedules.find((s) => s.doctor_id === user?.id);
  const colSpan = isDoctor ? 6 : 5;

  return (
    <div className="admin-page-container">
      {success && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.3)', color: '#16a34a', borderRadius: 10, marginBottom: 18, fontWeight: 600 }}>
          <CheckCircle2 size={18} /> {success}
        </div>
      )}
      {error && !modal && (
        <div style={{ padding: '12px 16px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#dc2626', borderRadius: 10, marginBottom: 18, fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
          {error}
          <button type="button" onClick={() => setError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={16} /></button>
        </div>
      )}

      {!isDoctor && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', marginBottom: 16, borderRadius: 10, background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.2)', color: '#2563eb', fontSize: '0.84rem' }}>
          <Info size={16} />
          View only. Doctors set and activate their own duty schedule from the Doctor Portal; this roster shows who is available.
        </div>
      )}

      {/* ── Doctor Shift Stat Cards & Countdown ── */}
      <div className="roster-stat-grid-3">
        <div className="roster-stat-card hover-card">
          <div className="roster-stat-icon" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
            <Stethoscope size={19} />
          </div>
          <div className="roster-stat-content">
            <div className="roster-stat-num">{onDutyToday.length}</div>
            <p className="roster-stat-label">Doctors On Shift</p>
            <div className="roster-stat-sub">
              {scheduledToday.length > 0 ? `${scheduledToday.length} scheduled today` : 'Active on duty today'}
            </div>
          </div>
        </div>

        <div className="roster-stat-card hover-card">
          <div className="roster-stat-icon" style={{ background: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6' }}>
            <Clock size={19} />
          </div>
          <div className="roster-stat-content">
            <div className="roster-stat-text-val">{shiftClock.currentLabel}</div>
            <p className="roster-stat-label">Current Shift</p>
            <div className="roster-stat-sub">{shiftClock.currentHours}</div>
          </div>
        </div>

        <div className="roster-stat-card hover-card roster-stat-span-mobile">
          <div className="roster-stat-icon" style={{ background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b' }}>
            <Timer size={19} />
          </div>
          <div className="roster-stat-content">
            <div className="roster-stat-text-val">{shiftClock.countdownText}</div>
            <p className="roster-stat-label">Next Shift In</p>
            <div className="roster-stat-sub">Until {shiftClock.nextLabel}</div>
          </div>
        </div>
      </div>

      {/* ── Doctor Duty Actions (Doctor Portal only) ── */}
      {isDoctor && (
        <div
          className="id-card"
          style={{
            marginBottom: 20,
            borderLeft: `4px solid ${myToday?.status === 'active' ? '#10b981' : '#3b82f6'}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--admin-text, #0f172a)' }}>
            {myToday?.status === 'active'
              ? 'Your shift duty is currently active today.'
              : 'Activate your duty shift when starting ward or ER coverage.'}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {myToday?.status === 'active' ? (
              <button type="button" className="action-btn outline" onClick={() => handleSetStatus(myToday, 'scheduled')} style={{ gap: 6 }}>
                <Power size={15} /> End My Duty
              </button>
            ) : (
              <button type="button" className="action-btn primary" onClick={handleActivateToday} style={{ background: '#10b981', gap: 6 }}>
                <Power size={15} /> {myToday ? "Activate Today's Duty" : 'Go On Duty Today'}
              </button>
            )}
            {myToday && (
              <button type="button" className="action-btn outline" onClick={() => openRelieverModal(myToday)} style={{ gap: 6 }}>
                <RefreshCw size={15} /> Hand Over to Reliever
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Roster Table Card ── */}
      <div className="admin-table-card">
        <div className="admin-table-controls" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={18} color="#3b82f6" />
            <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{isDoctor ? 'Duty Roster (My Schedule & Colleagues)' : 'Doctor Duty Roster'}</h3>
          </div>

          <div className="schedule-toolbar-controls">
            <div className="schedule-date-range">
              <label className="schedule-date-field">
                <span>From:</span>
                <input type="date" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} className="table-select" />
              </label>
              <label className="schedule-date-field">
                <span>To:</span>
                <input type="date" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} className="table-select" />
              </label>
            </div>
            {isDoctor && (
              <button type="button" className="btn-add" onClick={() => openAddModal(todayYmd, 'week')}>
                <Plus size={16} /> Plan My Schedule
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>Loading duty roster...</div>
        ) : schedules.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 18px', color: '#94a3b8' }}>
            {isDoctor
              ? 'No duty schedules in this date range. Click "Plan My Schedule" to add your duty days.'
              : 'No doctor duty schedules found in this date range.'}
          </div>
        ) : (
        <div className="admin-table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Doctor</th>
                <th>Shift Coverage</th>
                <th>Status</th>
                <th>Notes</th>
                {isDoctor && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => {
                  const isToday = s.schedule_date === todayYmd;
                  const isMine = s.doctor_id === user?.id;
                  return (
                    <tr key={s.id} style={isToday ? { background: 'rgba(16, 185, 129, 0.06)' } : undefined}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--admin-text, #0f172a)' }}>
                          {new Date(`${s.schedule_date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                        </div>
                        {isToday && <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#10b981' }}>● TODAY</span>}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {doctorName(s.doctor)}
                          {isMine && isDoctor && <span style={{ marginLeft: 6, fontSize: '0.7rem', color: '#2563eb', fontWeight: 700 }}>(You)</span>}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{s.doctor?.department || 'ER / Inpatient Ward'}</div>
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.84rem' }}>
                          <Clock size={14} color="#3b82f6" /> {shiftLabel(s.shift_type)}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <StatusBadge schedule={s} />
                          {s.is_reliever && (
                            <span className="badge warning">Reliever{s.relievedDoctor ? ` (for Dr. ${s.relievedDoctor.last_name})` : ''}</span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontSize: '0.84rem', color: '#64748b' }}>{s.notes || '—'}</td>
                      {isDoctor && (
                        <td style={{ textAlign: 'right' }}>
                          {isMine ? (
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                              {isToday && (
                                s.status === 'active' ? (
                                  <button type="button" className="action-btn outline" style={{ fontSize: '0.76rem', padding: '4px 10px' }} onClick={() => handleSetStatus(s, 'scheduled')}>
                                    <Power size={13} /> End Duty
                                  </button>
                                ) : (
                                  <button type="button" className="action-btn primary" style={{ fontSize: '0.76rem', padding: '4px 10px', background: '#10b981' }} onClick={() => handleSetStatus(s, 'active')}>
                                    <Power size={13} /> Activate
                                  </button>
                                )
                              )}
                              <button type="button" className="action-btn outline" style={{ fontSize: '0.76rem', padding: '4px 10px' }} onClick={() => openRelieverModal(s)} title="Hand over to a reliever doctor">
                                <RefreshCw size={13} /> Reliever
                              </button>
                              <button type="button" className="admin-action-btn delete" onClick={() => handleDelete(s.id)} title="Remove my schedule">
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              }
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* ── Plan My Schedule Modal (doctor only) ── */}
      {isDoctor && modal === 'add' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Plan My Duty Schedule</h3>
                <p className="modal-subtitle">Choose the days you are available. Activate your duty on the day you start.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)}><X size={20} /></button>
            </div>
            <form className="modal-form" onSubmit={handleSaveSchedule}>
              <div className="modal-body">
                {error && <div className="modal-alert-error">{error}</div>}

                <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                  {[{ id: 'week', label: '1-Week / Date Range' }, { id: 'single', label: 'Single Day' }].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setForm({ ...form, mode: m.id })}
                      style={{
                        flex: 1, padding: '8px 12px', borderRadius: 8, cursor: 'pointer', fontWeight: 600,
                        border: `1px solid ${form.mode === m.id ? '#3b82f6' : 'var(--admin-card-border, #cbd5e1)'}`,
                        background: form.mode === m.id ? 'rgba(59, 130, 246, 0.12)' : 'transparent',
                        color: form.mode === m.id ? '#3b82f6' : 'var(--admin-text-muted, #64748b)',
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {form.mode === 'week' ? (
                  <div className="modal-form-row">
                    <div className="modal-form-group">
                      <label>Start Date *</label>
                      <input type="date" value={form.start_date} min={todayYmd} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
                    </div>
                    <div className="modal-form-group">
                      <label>End Date *</label>
                      <input type="date" value={form.end_date} min={form.start_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required />
                    </div>
                  </div>
                ) : (
                  <div className="modal-form-group">
                    <label>Duty Date *</label>
                    <input type="date" value={form.schedule_date} min={todayYmd} onChange={(e) => setForm({ ...form, schedule_date: e.target.value })} required />
                  </div>
                )}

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
                  <input type="text" placeholder="e.g. Week 1 GP Duty Rotation" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn-primary" disabled={submitting}>{submitting ? 'Saving...' : 'Save Schedule'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Hand Over to Reliever Modal (doctor only) ── */}
      {isDoctor && modal === 'reliever' && selectedSchedule && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Hand Over Duty to Reliever</h3>
                <p className="modal-subtitle">Your duty on {selectedSchedule.schedule_date} will be covered by the selected doctor.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)}><X size={20} /></button>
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
                    {doctors.filter((d) => String(d.id) !== String(user?.id)).map((d) => (
                      <option key={d.id} value={d.id}>{doctorName(d)}</option>
                    ))}
                  </select>
                </div>
                <div className="modal-form-group">
                  <label>Reason / Endorsement Note</label>
                  <input type="text" placeholder="e.g. Covering duty while I am on leave" value={relieverForm.notes} onChange={(e) => setRelieverForm({ ...relieverForm, notes: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn-primary" disabled={submitting}>{submitting ? 'Updating...' : 'Confirm Hand Over'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
