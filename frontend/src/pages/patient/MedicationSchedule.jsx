import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { CheckCircle, XCircle, Clock, Calendar, AlertCircle, RotateCcw, Pill, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePortalSync } from '../../hooks/usePortalSync';

export default function MedicationSchedule() {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('today'); // 'today' | 'tomorrow' | 'all'
  const [processingId, setProcessingId] = useState(null);

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const meRes = await api.get('/patients/me');
      const pId = meRes.data.data.id;
      const schedRes = await api.get(`/schedules/patient/${pId}`);
      setSchedules(schedRes.data.data || []);
    } catch (err) {
      console.error('Failed to fetch schedules:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  usePortalSync(['schedule:updated', 'prescription:created', 'prescription:updated'], () => {
    fetchData(true);
  });

  async function handleConfirm(id) {
    if (!window.confirm("Confirm that you have taken this medication dose?")) return;
    try {
      setProcessingId(id);
      await api.post(`/schedules/${id}/confirm`);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to confirm dose.');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleUnconfirm(id) {
    if (!window.confirm("Undo dose confirmation?")) return;
    try {
      setProcessingId(id);
      await api.post(`/schedules/${id}/unconfirm`);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel confirmation.');
    } finally {
      setProcessingId(null);
    }
  }

  const isSameDay = (d1, d2) => {
    return d1.getFullYear() === d2.getFullYear() &&
           d1.getMonth() === d2.getMonth() &&
           d1.getDate() === d2.getDate();
  };

  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  // Group schedules
  const todaysSchedules = schedules.filter(s => isSameDay(new Date(s.scheduled_time), today));
  const tomorrowsSchedules = schedules.filter(s => isSameDay(new Date(s.scheduled_time), tomorrow));

  // Determine current display list
  let displayedSchedules = [];
  if (activeTab === 'today') {
    displayedSchedules = todaysSchedules;
  } else if (activeTab === 'tomorrow') {
    displayedSchedules = tomorrowsSchedules;
  } else {
    displayedSchedules = [...schedules].sort((a, b) => new Date(a.scheduled_time) - new Date(b.scheduled_time));
  }

  const completedToday = todaysSchedules.filter(s => s.status === 'completed' || s.status === 'administered').length;
  const totalToday = todaysSchedules.length;

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', paddingBottom: 40 }}>
      {/* Top Header Card */}
      <div className="id-card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--text-main, #f8fafc)' }}>
              Medication Schedule
            </h2>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.9rem' }}>
              Track daily dose times and tap to confirm taken medications.
            </p>
          </div>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 14px',
            borderRadius: 20,
            background: 'rgba(59, 130, 246, 0.12)',
            color: '#38bdf8',
            fontSize: '0.85rem',
            fontWeight: 600
          }}>
            <Calendar size={15} />
            {today.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
          </div>
        </div>

        {/* Today Adherence Summary Bar */}
        <div style={{
          marginTop: 18,
          padding: 14,
          borderRadius: 8,
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.06)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: '50%',
              background: 'rgba(16, 185, 129, 0.15)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <CheckCircle size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main, #f8fafc)' }}>
                Today's Progress: {completedToday} of {totalToday} Doses Taken
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)' }}>
                {totalToday === 0 ? 'No doses scheduled for today' : completedToday === totalToday ? 'All doses completed for today! Great job!' : `${totalToday - completedToday} dose(s) remaining today`}
              </div>
            </div>
          </div>
          <Link to="/patient/history" style={{
            fontSize: '0.85rem',
            color: '#38bdf8',
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 600
          }}>
            Adherence History <ChevronRight size={14} />
          </Link>
        </div>
      </div>

      {/* Filter Tabs */}
      <div style={{
        display: 'flex',
        gap: 8,
        marginBottom: 20,
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        paddingBottom: 8
      }}>
        <button
          onClick={() => setActiveTab('today')}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: activeTab === 'today' ? '#10b981' : 'rgba(255, 255, 255, 0.05)',
            color: activeTab === 'today' ? 'white' : 'var(--text-muted, #94a3b8)',
            fontWeight: 600,
            fontSize: '0.85rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          Today ({todaysSchedules.length})
        </button>
        <button
          onClick={() => setActiveTab('tomorrow')}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: activeTab === 'tomorrow' ? '#10b981' : 'rgba(255, 255, 255, 0.05)',
            color: activeTab === 'tomorrow' ? 'white' : 'var(--text-muted, #94a3b8)',
            fontWeight: 600,
            fontSize: '0.85rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          Tomorrow ({tomorrowsSchedules.length})
        </button>
        <button
          onClick={() => setActiveTab('all')}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: activeTab === 'all' ? '#10b981' : 'rgba(255, 255, 255, 0.05)',
            color: activeTab === 'all' ? 'white' : 'var(--text-muted, #94a3b8)',
            fontWeight: 600,
            fontSize: '0.85rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          Full Regimen ({schedules.length})
        </button>
      </div>

      {/* Schedules List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted, #94a3b8)' }}>
          <p>Loading schedule...</p>
        </div>
      ) : displayedSchedules.length === 0 ? (
        <div className="id-card" style={{ textAlign: 'center', padding: 40, border: '1px dashed rgba(255, 255, 255, 0.15)' }}>
          <Pill size={40} style={{ opacity: 0.3, margin: '0 auto 12px' }} />
          <h4 style={{ margin: '0 0 6px 0', color: 'var(--text-main, #f8fafc)' }}>No Medications Scheduled</h4>
          <p style={{ color: 'var(--text-muted, #94a3b8)', margin: 0, fontSize: '0.9rem' }}>
            {activeTab === 'today'
              ? 'You have no scheduled doses for today.'
              : activeTab === 'tomorrow'
              ? 'You have no scheduled doses for tomorrow.'
              : 'No medication schedule records found on your chart.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {displayedSchedules.map((s) => {
            const isCompleted = s.status === 'completed' || s.status === 'administered';
            const isMissed = s.status === 'missed';
            const isPending = s.status === 'pending';
            const schedDate = new Date(s.scheduled_time);
            const now = new Date();
            // Only allow confirming when the scheduled time has actually passed
            // and the date is not a future date (tomorrow or beyond)
            const isTimeUp = now >= schedDate && !isSameDay(schedDate, tomorrow) && schedDate <= now;
            const isOverdue = isPending && isTimeUp;
            const timeStr = schedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const dateStr = schedDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

            return (
              <div
                key={s.id}
                className="id-card"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 16,
                  borderRadius: 12,
                  border: isCompleted
                    ? '1px solid rgba(16, 185, 129, 0.3)'
                    : isMissed
                    ? '1px solid rgba(239, 68, 68, 0.3)'
                    : isOverdue
                    ? '1px solid rgba(245, 158, 11, 0.4)'
                    : '1px solid rgba(255, 255, 255, 0.08)',
                  background: isCompleted
                    ? 'rgba(16, 185, 129, 0.05)'
                    : isMissed
                    ? 'rgba(239, 68, 68, 0.05)'
                    : isOverdue
                    ? 'rgba(245, 158, 11, 0.05)'
                    : 'rgba(255, 255, 255, 0.02)',
                  flexWrap: 'wrap',
                  gap: 14
                }}
              >
                {/* Left side: Time badge & Info */}
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', minWidth: 260 }}>
                  <div style={{
                    width: 58,
                    height: 58,
                    borderRadius: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: isCompleted ? '#10b981' : isMissed ? '#ef4444' : isOverdue ? '#f59e0b' : '#3b82f6',
                    color: 'white',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    textAlign: 'center',
                    padding: 2,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                  }}>
                    <Clock size={16} style={{ marginBottom: 2 }} />
                    {timeStr}
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h4 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-main, #f8fafc)' }}>
                        {s.prescriptionItem?.medication_name}
                      </h4>
                      <span style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: 10,
                        background: 'rgba(255, 255, 255, 0.08)',
                        color: 'var(--text-muted, #94a3b8)'
                      }}>
                        {s.prescriptionItem?.dosage}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>Route: {s.prescriptionItem?.route || 'Oral'}</span>
                      <span>•</span>
                      <span>{dateStr}</span>
                      {isOverdue && (
                        <span style={{ color: '#f59e0b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 3 }}>
                          <AlertCircle size={12} /> Due
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right side: Action Button or Status Badge */}
                <div>
                  {isCompleted ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: '#10b981',
                          padding: '4px 12px',
                          borderRadius: 20,
                          fontSize: '0.85rem',
                          fontWeight: 700
                        }}>
                          <CheckCircle size={15} /> Taken
                        </span>
                        {s.administered_at && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted, #94a3b8)', marginTop: 3 }}>
                            {new Date(s.administered_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        )}
                      </div>
                      {s.status === 'completed' && (
                        <button
                          onClick={() => handleUnconfirm(s.id)}
                          disabled={processingId === s.id}
                          title="Undo confirmation"
                          style={{
                            background: 'transparent',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            color: 'var(--text-muted, #94a3b8)',
                            borderRadius: 6,
                            padding: '6px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <RotateCcw size={14} />
                        </button>
                      )}
                    </div>
                  ) : isMissed ? (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: 'rgba(239, 68, 68, 0.15)',
                      color: '#ef4444',
                      padding: '4px 12px',
                      borderRadius: 20,
                      fontSize: '0.85rem',
                      fontWeight: 700
                    }}>
                      <XCircle size={15} /> Missed
                    </span>
                  ) : isTimeUp ? (
                    <button
                      onClick={() => handleConfirm(s.id)}
                      disabled={processingId === s.id}
                      style={{
                        background: '#10b981',
                        color: 'white',
                        border: 'none',
                        padding: '8px 16px',
                        borderRadius: 8,
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)'
                      }}
                    >
                      <CheckCircle size={15} />
                      {processingId === s.id ? 'Saving...' : 'Confirm Taken'}
                    </button>
                  ) : (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      background: 'rgba(59, 130, 246, 0.12)',
                      color: '#38bdf8',
                      border: '1px solid rgba(59, 130, 246, 0.25)',
                      padding: '6px 14px',
                      borderRadius: 20,
                      fontSize: '0.82rem',
                      fontWeight: 600
                    }}>
                      <Clock size={13} /> Upcoming
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
