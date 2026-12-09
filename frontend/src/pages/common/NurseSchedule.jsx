import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import { useAuth } from '../../hooks/useAuth';
import {
  NURSE_SHIFTS,
  getManilaShiftNow,
  getManilaShiftCountdown,
  parseNurseRoles,
} from '../../utils/nurseRole';
import NurseRolePicker, { NurseRoleBadges } from '../../components/nurse/NurseRolePicker';
import {
  CalendarDays, Users, ShieldCheck, Activity, Pill, Plus, Trash2, X,
  CheckCircle2, Clock, Power, Info, Timer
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

function nurseName(n) {
  if (!n) return '—';
  return `${n.first_name || ''} ${n.last_name || ''}`.trim();
}

function shiftLabel(shift) {
  return NURSE_SHIFTS.find((s) => s.value === shift)?.shortLabel || shift;
}

/**
 * Nurse Duty Roster & Multi-Role Shift Activation.
 * - Admin / Info Desk / Doctor: view-only roster showing On Duty nurses & shift role(s).
 * - Nurse: plans schedules and activates today's duty with 1 or more shift roles:
 *   Medication Nurse | Nurse Attendant | Charge Nurse.
 */
export default function NurseSchedule() {
  const { user, refreshUser } = useAuth();
  const isNurse = user?.role === 'nurse';

  const [schedules, setSchedules] = useState([]);
  const [todayInfo, setTodayInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // null | 'add'
  const [submitting, setSubmitting] = useState(false);
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const todayYmd = getTodayYmd();
  const [rangeStart, setRangeStart] = useState(todayYmd);
  const [rangeEnd, setRangeEnd] = useState(addDaysYmd(todayYmd, 13));

  const defaultRoles = parseNurseRoles(user?.staff_position);
  const initialRoles = defaultRoles.length > 0 ? defaultRoles : ['Medication Nurse'];

  const [activateShift, setActivateShift] = useState(() => getManilaShiftNow());
  const [activateRoles, setActivateRoles] = useState(initialRoles);
  const [shiftClock, setShiftClock] = useState(() => getManilaShiftCountdown());

  useEffect(() => {
    const id = setInterval(() => {
      setShiftClock(getManilaShiftCountdown());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const [form, setForm] = useState({
    mode: 'week',
    schedule_date: todayYmd,
    start_date: todayYmd,
    end_date: addDaysYmd(todayYmd, 6),
    shift: getManilaShiftNow(),
    duty_roles: initialRoles,
    notes: '',
  });

  const fetchAll = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [schedRes, todayRes] = await Promise.all([
        api.get('/nurse-schedules', { params: { start_date: rangeStart, end_date: rangeEnd } }),
        api.get('/nurse-schedules/today'),
      ]);
      setSchedules((schedRes.data?.data || []).filter((s) => s.status !== 'cancelled'));
      const todayData = todayRes.data?.data || null;
      setTodayInfo(todayData);
      if (todayData?.myActive) {
        setActivateShift(todayData.myActive.shift);
        const activeRoles = parseNurseRoles(todayData.myActive.duty_roles?.length ? todayData.myActive.duty_roles : todayData.myActive.duty_role);
        if (activeRoles.length > 0) setActivateRoles(activeRoles);
      }
    } catch (err) {
      console.error('Failed to load nurse schedules:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [rangeStart, rangeEnd]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  usePortalSync(['nurse_schedule:updated'], () => {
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
      shift: getManilaShiftNow(),
      duty_roles: activateRoles.length > 0 ? activateRoles : ['Medication Nurse'],
      notes: '',
    });
    setError('');
    setModal('add');
  }

  async function handleSaveSchedule(e) {
    e.preventDefault();
    if (!form.duty_roles || form.duty_roles.length === 0) {
      setError('Select at least one role for this shift.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const payload =
        form.mode === 'week'
          ? { start_date: form.start_date, end_date: form.end_date, shift: form.shift, duty_roles: form.duty_roles, notes: form.notes || null }
          : { schedule_date: form.schedule_date, shift: form.shift, duty_roles: form.duty_roles, notes: form.notes || null };
      await api.post('/nurse-schedules', payload);
      flash('Your shift schedule has been saved. Activate your duty when your shift starts.');
      setModal(null);
      await refreshUser?.();
      fetchAll(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save schedule.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActivateDuty() {
    if (!activateRoles || activateRoles.length === 0) {
      setError('Select at least one shift role.');
      return;
    }
    setActivating(true);
    setError('');
    try {
      const res = await api.post('/nurse-schedules/activate-today', {
        shift: activateShift,
        duty_roles: activateRoles,
      });
      await refreshUser?.();
      flash(res.data?.message || `On duty as ${activateRoles.join(' + ')}.`);
      fetchAll(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to activate duty.');
    } finally {
      setActivating(false);
    }
  }

  async function handleSetStatus(sched, status) {
    setActivating(true);
    setError('');
    try {
      const res = await api.put(`/nurse-schedules/${sched.id}/status`, { status });
      await refreshUser?.();
      flash(res.data?.message || 'Duty status updated.');
      fetchAll(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update duty status.');
    } finally {
      setActivating(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Remove this nurse duty schedule entry?')) return;
    try {
      await api.delete(`/nurse-schedules/${id}`);
      await refreshUser?.();
      flash('Schedule entry removed.');
      fetchAll(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete schedule entry.');
    }
  }

  const todaySchedules = todayInfo?.schedules || [];
  const onDutyToday = todaySchedules.filter((s) => s.status === 'active');
  const myActive = todayInfo?.myActive || onDutyToday.find((s) => s.nurse_id === user?.id) || null;
  const colSpan = isNurse ? 7 : 6;

  const roleCounts = onDutyToday.reduce((acc, s) => {
    const roles = parseNurseRoles(s.duty_roles?.length ? s.duty_roles : s.duty_role);
    if (roles.includes('Charge Nurse')) acc.charge += 1;
    if (roles.includes('Nurse Attendant')) acc.na += 1;
    if (roles.includes('Medication Nurse')) acc.med += 1;
    return acc;
  }, { charge: 0, na: 0, med: 0 });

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

      {!isNurse && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', marginBottom: 16, borderRadius: 10, background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.2)', color: '#2563eb', fontSize: '0.84rem' }}>
          <Info size={16} />
          View only. Nurses activate their own shift duty and choose one or more shift roles (Medication Nurse, Nurse Attendant, Charge Nurse) in the Nurse Portal.
        </div>
      )}

      {/* ── Nurse On-Duty KPIs, Role Breakdown & Shift Countdown ── */}
      <div className="roster-stat-grid">
        <div className="roster-stat-card hover-card">
          <div className="roster-stat-icon" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
            <Users size={19} />
          </div>
          <div className="roster-stat-content">
            <div className="roster-stat-num">{onDutyToday.length}</div>
            <p className="roster-stat-label">Nurses On Duty</p>
            <div className="roster-stat-sub">Active this shift</div>
          </div>
        </div>

        <div className="roster-stat-card hover-card">
          <div className="roster-stat-icon" style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6' }}>
            <ShieldCheck size={19} />
          </div>
          <div className="roster-stat-content">
            <div className="roster-stat-num">{roleCounts.charge}</div>
            <p className="roster-stat-label">Charge Nurse</p>
            <div className="roster-stat-sub">Supervisory coverage</div>
          </div>
        </div>

        <div className="roster-stat-card hover-card">
          <div className="roster-stat-icon" style={{ background: 'rgba(20, 184, 166, 0.14)', color: '#14b8a6' }}>
            <Activity size={19} />
          </div>
          <div className="roster-stat-content">
            <div className="roster-stat-num">{roleCounts.na}</div>
            <p className="roster-stat-label">Nurse Attendant (NA)</p>
            <div className="roster-stat-sub">Vitals, I/O &amp; IV fluids</div>
          </div>
        </div>

        <div className="roster-stat-card hover-card">
          <div className="roster-stat-icon" style={{ background: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6' }}>
            <Pill size={19} />
          </div>
          <div className="roster-stat-content">
            <div className="roster-stat-num">{roleCounts.med}</div>
            <p className="roster-stat-label">Medication Nurse</p>
            <div className="roster-stat-sub">MAR &amp; oral doses</div>
          </div>
        </div>

        <div className="roster-stat-card hover-card">
          <div className="roster-stat-icon" style={{ background: 'rgba(99, 102, 241, 0.14)', color: '#6366f1' }}>
            <Clock size={19} />
          </div>
          <div className="roster-stat-content">
            <div className="roster-stat-text-val">{shiftClock.currentLabel}</div>
            <p className="roster-stat-label">Current Shift</p>
            <div className="roster-stat-sub">{shiftClock.currentHours}</div>
          </div>
        </div>

        <div className="roster-stat-card hover-card">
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

      {/* ── Nurse Shift Duty Activation Card (Nurse Portal only) ── */}
      {isNurse && (
        <div
          className="id-card"
          style={{ marginBottom: 20, borderLeft: `4px solid ${myActive ? '#10b981' : '#3b82f6'}` }}
        >
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            width: '100%',
            boxSizing: 'border-box',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
                {myActive ? `Active: ${(myActive.duty_roles?.length ? myActive.duty_roles : [myActive.duty_role]).join(' + ')}` : 'Activate My Shift Duty (Pick 1 or more roles)'}
              </span>
              <select
                value={activateShift}
                onChange={(e) => setActivateShift(e.target.value)}
                style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--admin-card-border, #cbd5e1)', background: 'var(--input-bg, #fff)', fontSize: '0.82rem' }}
              >
                {NURSE_SHIFTS.map((sh) => (
                  <option key={sh.value} value={sh.value}>{sh.shortLabel}</option>
                ))}
              </select>
            </div>

            <NurseRolePicker value={activateRoles} onChange={setActivateRoles} compact />

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="action-btn primary"
                onClick={handleActivateDuty}
                disabled={activating}
                style={{ background: '#10b981', gap: 6, flex: '1 1 180px', justifyContent: 'center' }}
              >
                <Power size={15} />
                {activating ? 'Updating...' : myActive ? 'Update Active Duty / Roles' : 'Go On Duty Today'}
              </button>
              {myActive && (
                <button
                  type="button"
                  className="action-btn outline"
                  onClick={() => handleSetStatus(myActive, 'scheduled')}
                  disabled={activating}
                  style={{ gap: 6, flex: '1 1 110px', justifyContent: 'center' }}
                >
                  End Duty
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Roster Table Card ── */}
      <div className="admin-table-card">
        <div className="admin-table-controls" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={18} color="#3b82f6" />
            <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{isNurse ? 'Nurse Duty Roster (My Schedule & Colleagues)' : 'Nurse Duty Roster'}</h3>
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
            {isNurse && (
              <button type="button" className="btn-add" onClick={() => openAddModal(todayYmd, 'week')}>
                <Plus size={16} /> Plan My Schedule
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>Loading nurse duty roster...</div>
        ) : schedules.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 18px', color: '#94a3b8' }}>
            {isNurse
              ? 'No nurse shift schedules in this date range. Click "Plan My Schedule" or "Go On Duty Today" above.'
              : 'No nurse duty schedules found in this date range.'}
          </div>
        ) : (
        <div className="admin-table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Nurse</th>
                <th>Shift</th>
                <th>Shift Role(s)</th>
                <th>Status</th>
                <th>Notes</th>
                {isNurse && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => {
                  const isToday = s.schedule_date === todayYmd;
                  const isMine = s.nurse_id === user?.id;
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
                          {nurseName(s.nurse)}
                          {isMine && isNurse && <span style={{ marginLeft: 6, fontSize: '0.7rem', color: '#2563eb', fontWeight: 700 }}>(You)</span>}
                        </div>
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.84rem' }}>
                          <Clock size={14} color="#3b82f6" /> {shiftLabel(s.shift)}
                        </span>
                      </td>
                      <td>
                        <NurseRoleBadges roles={s.duty_roles} fallback={s.duty_role} />
                      </td>
                      <td>
                        <span className={`badge ${s.status === 'active' ? 'active' : 'pending'}`}>
                          {s.status === 'active' ? 'On Duty' : 'Scheduled'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.84rem', color: '#64748b' }}>{s.notes || '—'}</td>
                      {isNurse && (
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

      {/* ── Plan My Schedule Modal (nurse only) ── */}
      {isNurse && modal === 'add' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Plan My Nursing Shift Schedule</h3>
                <p className="modal-subtitle">Select your shift and 1 or more roles you will cover.</p>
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
                  <label>Shift *</label>
                  <select value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })} required>
                    {NURSE_SHIFTS.map((sh) => (
                      <option key={sh.value} value={sh.value}>{sh.label}</option>
                    ))}
                  </select>
                </div>

                <div className="modal-form-group">
                  <label>Role(s) for Shift * <span style={{ fontWeight: 400, fontSize: '0.78rem', color: '#64748b' }}>(select 1 or more)</span></label>
                  <NurseRolePicker value={form.duty_roles} onChange={(roles) => setForm({ ...form, duty_roles: roles })} />
                </div>

                <div className="modal-form-group">
                  <label>Notes (Optional)</label>
                  <input type="text" placeholder="e.g. Dual Charge + Medication Nurse coverage" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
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
    </div>
  );
}
