import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { Pill, CheckCircle, Clock, TrendingUp, Calendar, ArrowRight } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePortalSync } from '../../hooks/usePortalSync';
import { Link } from 'react-router-dom';

export default function PatientDashboard() {
  const { user } = useAuth();
  const [schedules, setSchedules] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const meRes = await api.get('/patients/me');
      const pId = meRes.data.data.id;

      const [schedRes, presRes] = await Promise.all([
        api.get(`/schedules/patient/${pId}`),
        api.get('/prescriptions', { params: { patient_id: pId } })
      ]);

      setSchedules(schedRes.data.data || []);
      setPrescriptions(presRes.data.data || []);
    } catch (err) {
      console.error('Failed to load patient dashboard:', err);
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

  const isSameDay = (d1, d2) => {
    return d1.getFullYear() === d2.getFullYear() &&
           d1.getMonth() === d2.getMonth() &&
           d1.getDate() === d2.getDate();
  };

  const today = new Date();
  const isTaken = (s) => s.status === 'completed' || s.status === 'administered';

  // Today's schedules
  const todaysSchedules = schedules.filter(s => isSameDay(new Date(s.scheduled_time), today));
  const completedToday = todaysSchedules.filter(isTaken);

  // Adherence rates
  const todayAdherencePct = todaysSchedules.length > 0
    ? Math.round((completedToday.length / todaysSchedules.length) * 100)
    : 100;

  const totalCompleted = schedules.filter(isTaken).length;
  const totalMissed = schedules.filter(s => s.status === 'missed').length;
  const totalEvaluated = totalCompleted + totalMissed;
  const overallAdherencePct = totalEvaluated > 0
    ? Math.round((totalCompleted / totalEvaluated) * 100)
    : 100;

  const activePrescriptionsCount = prescriptions.filter(p => p.status === 'active').length;

  return (
    <div style={{ maxWidth: 840, margin: '0 auto', paddingBottom: 60 }}>
      {/* Header Greeting */}
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: 0, color: 'var(--text-main, #f8fafc)' }}>
          Hello, {user?.first_name || 'Patient'}
        </h2>
        <p style={{ color: 'var(--text-muted, #94a3b8)', margin: '4px 0 0 0', fontSize: '0.88rem' }}>
          Here is your personal adherence progress snapshot.
        </p>
      </div>

      {/* KPI Stats Grid (2x2 on mobile, 4 columns on desktop) */}
      <div className="patient-stat-grid" style={{ marginBottom: 20 }}>
        <div className="patient-stat-card">
          <div className="patient-stat-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
            <Pill size={20} />
          </div>
          <div className="patient-stat-content">
            <h3 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700 }}>{todaysSchedules.length}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.8rem' }}>Meds Today</p>
          </div>
        </div>

        <div className="patient-stat-card">
          <div className="patient-stat-icon" style={{ background: 'rgba(14, 165, 233, 0.15)', color: '#0ea5e9' }}>
            <CheckCircle size={20} />
          </div>
          <div className="patient-stat-content">
            <h3 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700 }}>{completedToday.length}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.8rem' }}>Taken Today</p>
          </div>
        </div>

        <div className="patient-stat-card">
          <div className="patient-stat-icon" style={{ background: 'rgba(234, 88, 12, 0.15)', color: '#ea580c' }}>
            <Clock size={20} />
          </div>
          <div className="patient-stat-content">
            <h3 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700 }}>{todayAdherencePct}%</h3>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.8rem' }}>Daily Adherence</p>
          </div>
        </div>

        <div className="patient-stat-card">
          <div className="patient-stat-icon" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#a855f7' }}>
            <TrendingUp size={20} />
          </div>
          <div className="patient-stat-content">
            <h3 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700 }}>{overallAdherencePct}%</h3>
            <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.8rem' }}>Course Rate</p>
          </div>
        </div>
      </div>

      {/* Today's Adherence Donut Progress Card */}
      <div className="id-card" style={{ marginBottom: 20, padding: '20px 16px' }}>
        <div style={{ textAlign: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: '0 0 4px 0', fontSize: '1.15rem', color: 'var(--text-main, #f8fafc)', fontWeight: 700 }}>
            Today's Adherence Progress
          </h3>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted, #94a3b8)' }}>
            Daily medication intake status
          </p>
        </div>

        <div style={{ textAlign: 'center' }}>
          <div style={{
            width: 140,
            height: 140,
            borderRadius: '50%',
            background: `conic-gradient(#10b981 ${todaysSchedules.length > 0 ? (completedToday.length / todaysSchedules.length) * 100 : 0}%, rgba(148, 163, 184, 0.2) 0)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            boxShadow: '0 4px 14px rgba(0,0,0,0.15)'
          }}>
            <div style={{
              width: 108,
              height: 108,
              borderRadius: '50%',
              background: 'var(--card-bg, #0f172a)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'column'
            }}>
              <span style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main, #f8fafc)', lineHeight: 1 }}>
                {todayAdherencePct}%
              </span>
              <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600, marginTop: 4 }}>
                {completedToday.length}/{todaysSchedules.length} Taken
              </span>
            </div>
          </div>

          <p style={{
            color: 'var(--text-muted, #94a3b8)',
            margin: '0 auto',
            fontSize: '0.88rem',
            maxWidth: 320,
            lineHeight: 1.4
          }}>
            {todaysSchedules.length === 0 ? (
              'No medications scheduled for today.'
            ) : completedToday.length === todaysSchedules.length ? (
              <>You have completed all <strong>{completedToday.length} of {todaysSchedules.length}</strong> scheduled doses today!</>
            ) : (
              <>You have taken <strong>{completedToday.length} of {todaysSchedules.length}</strong> scheduled doses today.</>
            )}
          </p>
        </div>
      </div>

      {/* Quick Portal Navigation Banners */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
        <Link
          to="/patient/schedule"
          className="id-card"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 16,
            borderRadius: 12,
            textDecoration: 'none',
            border: '1px solid rgba(59, 130, 246, 0.25)',
            background: 'rgba(59, 130, 246, 0.04)',
            transition: 'all 0.2s'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: 'rgba(59, 130, 246, 0.15)',
              color: '#38bdf8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Calendar size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main, #f8fafc)' }}>
                Medication Schedule
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #94a3b8)', marginTop: 2 }}>
                Confirm taken doses &amp; view schedule
              </div>
            </div>
          </div>
          <ArrowRight size={16} color="#38bdf8" />
        </Link>

        <Link
          to="/patient/prescriptions"
          className="id-card"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 16,
            borderRadius: 12,
            textDecoration: 'none',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            background: 'rgba(16, 185, 129, 0.04)',
            transition: 'all 0.2s'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: 'rgba(16, 185, 129, 0.15)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Pill size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main, #f8fafc)' }}>
                Prescription Regimens
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #94a3b8)', marginTop: 2 }}>
                {activePrescriptionsCount} active prescription on file
              </div>
            </div>
          </div>
          <ArrowRight size={16} color="#10b981" />
        </Link>
      </div>
    </div>
  );
}
