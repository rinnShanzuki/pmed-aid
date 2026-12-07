import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { CheckCircle, XCircle, Clock, TrendingUp, Calendar, AlertCircle, ShieldCheck, Pill } from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import { usePortalSync } from '../../hooks/usePortalSync';

export default function AdherenceHistory() {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all' | 'completed' | 'pending' | 'missed'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const meRes = await api.get('/patients/me');
      const pId = meRes.data.data.id;
      const schedRes = await api.get(`/schedules/patient/${pId}`);
      setSchedules(schedRes.data.data || []);
    } catch (err) {
      console.error('Failed to load adherence history:', err);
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

  const isTaken = (s) => s.status === 'completed' || s.status === 'administered';
  const completed = schedules.filter(isTaken);
  const missed = schedules.filter(s => s.status === 'missed');
  const pending = schedules.filter(s => s.status === 'pending');

  const evaluatedCount = completed.length + missed.length;
  const overallAdherence = evaluatedCount > 0
    ? Math.round((completed.length / evaluatedCount) * 100)
    : (completed.length > 0 ? 100 : 100);

  // Group schedules by date for 7-day trend chart
  const dateMap = new Map();
  schedules.forEach(s => {
    const dStr = new Date(s.scheduled_time).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      weekday: 'short'
    });
    if (!dateMap.has(dStr)) {
      dateMap.set(dStr, { dateLabel: dStr, total: 0, completed: 0, missed: 0, rawDate: new Date(s.scheduled_time) });
    }
    const day = dateMap.get(dStr);
    day.total += 1;
    if (isTaken(s)) day.completed += 1;
    if (s.status === 'missed') day.missed += 1;
  });

  const trendDays = Array.from(dateMap.values())
    .sort((a, b) => a.rawDate - b.rawDate)
    .slice(0, 7);

  // Filter list
  let filteredList = [...schedules].sort((a, b) => new Date(b.scheduled_time) - new Date(a.scheduled_time));
  if (filter === 'completed') filteredList = completed.sort((a, b) => new Date(b.scheduled_time) - new Date(a.scheduled_time));
  if (filter === 'pending') filteredList = pending.sort((a, b) => new Date(a.scheduled_time) - new Date(b.scheduled_time));
  if (filter === 'missed') filteredList = missed.sort((a, b) => new Date(b.scheduled_time) - new Date(a.scheduled_time));

  // 5 items per page pagination
  const paginatedList = filteredList.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleFilterChange = (newFilter) => {
    setFilter(newFilter);
    setCurrentPage(1);
  };

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', paddingBottom: 60 }}>
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--text-main, #f8fafc)' }}>
          Adherence History & Analytics
        </h2>
        <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.9rem' }}>
          Real-time metrics, adherence trends, and verified intake audit logs.
        </p>
      </div>

      {/* KPI Stat Cards */}
      <div className="patient-stat-grid" style={{ marginBottom: 24 }}>
        <div className="patient-stat-card">
          <div className="patient-stat-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
            <TrendingUp size={24} />
          </div>
          <div className="patient-stat-content">
            <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{overallAdherence}%</h3>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem' }}>Adherence Rate</p>
          </div>
        </div>

        <div className="patient-stat-card">
          <div className="patient-stat-icon" style={{ background: 'rgba(14, 165, 233, 0.15)', color: '#0ea5e9' }}>
            <CheckCircle size={24} />
          </div>
          <div className="patient-stat-content">
            <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{completed.length}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem' }}>Doses Taken</p>
          </div>
        </div>

        <div className="patient-stat-card">
          <div className="patient-stat-icon" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
            <Clock size={24} />
          </div>
          <div className="patient-stat-content">
            <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{pending.length}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem' }}>Upcoming Doses</p>
          </div>
        </div>

        <div className="patient-stat-card">
          <div className="patient-stat-icon" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
            <XCircle size={24} />
          </div>
          <div className="patient-stat-content">
            <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{missed.length}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem' }}>Missed Doses</p>
          </div>
        </div>
      </div>

      {/* 7-Day Adherence Trend Chart */}
      <div className="id-card" style={{ marginBottom: 24 }}>
        <div className="id-section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-main, #f8fafc)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Calendar size={18} color="#10b981" /> 7-Day Adherence Trend
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)' }}>
            Prescription Course Tracking
          </span>
        </div>

        <div style={{ padding: '20px 0 0 0' }}>
          {trendDays.length === 0 ? (
            <p style={{ color: 'var(--text-muted, #94a3b8)', textAlign: 'center', margin: '16px 0' }}>
              No trend data available.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${trendDays.length}, 1fr)`, gap: 10, overflowX: 'auto' }}>
              {trendDays.map((d, idx) => {
                const pct = d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0;
                const isToday = new Date().toDateString() === d.rawDate.toDateString();

                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      padding: '14px 8px',
                      borderRadius: 10,
                      background: isToday ? 'rgba(59, 130, 246, 0.12)' : 'rgba(255, 255, 255, 0.02)',
                      border: isToday ? '1px solid rgba(59, 130, 246, 0.35)' : '1px solid rgba(255, 255, 255, 0.06)',
                      minWidth: 80
                    }}
                  >
                    <span style={{
                      fontSize: '0.75rem',
                      fontWeight: isToday ? 700 : 500,
                      color: isToday ? '#38bdf8' : 'var(--text-muted, #94a3b8)',
                      marginBottom: 8,
                      textAlign: 'center'
                    }}>
                      {d.dateLabel}
                    </span>

                    {/* Progress Bar Container */}
                    <div style={{
                      width: 14,
                      height: 90,
                      borderRadius: 10,
                      background: 'rgba(255, 255, 255, 0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                      overflow: 'hidden',
                      marginBottom: 10
                    }}>
                      <div style={{
                        width: '100%',
                        height: `${pct}%`,
                        background: pct === 100 ? '#10b981' : pct > 0 ? '#38bdf8' : 'transparent',
                        transition: 'height 0.3s ease'
                      }} />
                    </div>

                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main, #f8fafc)' }}>
                      {d.completed}/{d.total}
                    </span>

                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      marginTop: 4,
                      color: pct === 100 ? '#10b981' : pct > 0 ? '#38bdf8' : 'var(--text-muted, #94a3b8)'
                    }}>
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Filter Tabs & Detailed Table */}
      <div className="id-card">
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 16
        }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-main, #f8fafc)' }}>
            Intake Log Records
          </h3>

          {/* Mobile Status Dropdown (visible on small screens) */}
          <div className="history-filter-select-wrap">
            <select
              value={filter}
              onChange={(e) => handleFilterChange(e.target.value)}
              className="history-status-select"
            >
              <option value="all">All Records ({schedules.length})</option>
              <option value="completed">Taken ({completed.length})</option>
              <option value="pending">Upcoming ({pending.length})</option>
              <option value="missed">Missed ({missed.length})</option>
            </select>
          </div>

          {/* Desktop Filter Tabs (hidden on small screens) */}
          <div className="history-filter-tabs">
            <button
              onClick={() => handleFilterChange('all')}
              className={`history-tab-btn ${filter === 'all' ? 'active' : ''}`}
            >
              All ({schedules.length})
            </button>
            <button
              onClick={() => handleFilterChange('completed')}
              className={`history-tab-btn ${filter === 'completed' ? 'active' : ''}`}
            >
              Taken ({completed.length})
            </button>
            <button
              onClick={() => handleFilterChange('pending')}
              className={`history-tab-btn ${filter === 'pending' ? 'active' : ''}`}
            >
              Upcoming ({pending.length})
            </button>
            <button
              onClick={() => handleFilterChange('missed')}
              className={`history-tab-btn ${filter === 'missed' ? 'missed-active' : ''}`}
            >
              Missed ({missed.length})
            </button>
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--text-muted, #94a3b8)', textAlign: 'center', padding: 24 }}>Loading history...</p>
        ) : filteredList.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted, #94a3b8)' }}>
            <Pill size={36} style={{ opacity: 0.3, margin: '0 auto 8px' }} />
            <p style={{ margin: 0 }}>No records match the selected filter.</p>
          </div>
        ) : (
          <>
            <div className="id-table-container">
              <table className="id-table">
                <thead>
                  <tr>
                    <th>Scheduled Time</th>
                    <th>Medication</th>
                    <th>Dosage</th>
                    <th>Status</th>
                    <th>Administered / Confirmed</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedList.map((s) => {
                    const isDone = isTaken(s);
                    const isMissed = s.status === 'missed';
                    const dateObj = new Date(s.scheduled_time);

                    return (
                      <tr key={s.id}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-main, #f8fafc)' }}>
                            {dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)' }}>
                            {dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </td>
                        <td style={{ fontWeight: 600, color: 'var(--text-main, #f8fafc)' }}>
                          {s.prescriptionItem?.medication_name}
                        </td>
                        <td style={{ color: 'var(--text-muted, #94a3b8)' }}>
                          {s.prescriptionItem?.dosage} • {s.prescriptionItem?.route || 'Oral'}
                        </td>
                        <td>
                          {isDone ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: 'rgba(16, 185, 129, 0.15)',
                              color: '#10b981',
                              padding: '3px 10px',
                              borderRadius: 12,
                              fontSize: '0.8rem',
                              fontWeight: 700
                            }}>
                              <CheckCircle size={13} /> Completed
                            </span>
                          ) : isMissed ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: 'rgba(239, 68, 68, 0.15)',
                              color: '#ef4444',
                              padding: '3px 10px',
                              borderRadius: 12,
                              fontSize: '0.8rem',
                              fontWeight: 700
                            }}>
                              <XCircle size={13} /> Missed
                            </span>
                          ) : (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: 'rgba(245, 158, 11, 0.15)',
                              color: '#f59e0b',
                              padding: '3px 10px',
                              borderRadius: 12,
                              fontSize: '0.8rem',
                              fontWeight: 700
                            }}>
                              <Clock size={13} /> Upcoming
                            </span>
                          )}
                        </td>
                        <td style={{ color: 'var(--text-muted, #94a3b8)', fontSize: '0.85rem' }}>
                          {s.administered_at ? (
                            <div>
                              <span style={{ color: 'var(--text-main, #f8fafc)', fontWeight: 600 }}>
                                {new Date(s.administered_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              <div style={{ fontSize: '0.75rem', color: '#10b981' }}>Verified Taken</div>
                            </div>
                          ) : (
                            <span style={{ opacity: 0.5 }}>--</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Component */}
            <div style={{ marginTop: 14 }}>
              <Pagination
                currentPage={currentPage}
                totalItems={filteredList.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                itemName="doses"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
