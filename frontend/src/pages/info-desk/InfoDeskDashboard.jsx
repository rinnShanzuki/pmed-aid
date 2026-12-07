import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import { useTheme } from '../../contexts/ThemeContext';
import { BedDouble, Users, FileSignature, Clock } from 'lucide-react';
import { AreaChart, Area, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

export default function InfoDeskDashboard() {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const [stats, setStats] = useState({ newAdmissions: 0, activePatients: 0, recentPrescriptions: 0, pendingAdmissions: 0, dischargedPatients: 0, admissionTrend: [], adherenceTrend: [] });

  const fetchDashboard = useCallback(() => {
    api.get('/info-desk/dashboard')
      .then(({ data }) => setStats(data.data))
      .catch(err => console.error('Dashboard fetch error:', err));
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  usePortalSync(['schedule:updated', 'prescription:created', 'prescription:updated', 'admission:created', 'admission:discharged', 'consultation:created', 'consultation:completed'], () => {
    fetchDashboard();
  });

  const statCards = [
    { label: 'New Admissions Today', value: stats.newAdmissions, sub: 'Patients admitted today', icon: <BedDouble size={20} />, bg: 'rgba(59, 130, 246, 0.08)', color: '#2563eb', route: '/info-desk/admissions', state: { tab: 'admitted', filter: 'today' } },
    { label: 'Total Active Patients', value: stats.activePatients, sub: 'Currently in rooms', icon: <Users size={20} />, bg: 'rgba(139, 92, 246, 0.08)', color: '#7c3aed', route: '/info-desk/monitoring' },
    { label: 'Recent Prescriptions', value: stats.recentPrescriptions, sub: 'Encoded in last 7 days', icon: <FileSignature size={20} />, bg: 'rgba(34, 197, 94, 0.08)', color: '#16a34a', route: '/info-desk/prescriptions', state: { tab: 'all', filter: 'recent' } },
    { label: 'Pending Admissions', value: stats.pendingAdmissions, sub: 'Require room assignment', icon: <Clock size={20} />, bg: 'rgba(217, 119, 6, 0.08)', color: '#d97706', route: '/info-desk/admissions', state: { tab: 'pending_admissions' } },
  ];

  const admissionTrendData = stats.admissionTrend && stats.admissionTrend.length > 0
    ? stats.admissionTrend
    : [
      { day: 'Mon', admissions: 0 },
      { day: 'Tue', admissions: 0 },
      { day: 'Wed', admissions: 0 },
      { day: 'Thu', admissions: 0 },
      { day: 'Fri', admissions: 0 },
    ];

  const patientStatusData = [
    { name: 'Admitted', value: stats.activePatients },
    { name: 'Discharged', value: stats.dischargedPatients },
    { name: 'Pending Admission', value: stats.pendingAdmissions },
  ];

  const COLORS = ['#3b82f6', '#22c55e', '#f97316'];

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 4px 0' }}>Overview</h2>
        <p style={{ color: '#64748b', margin: '4px 0 0 0', fontSize: '0.88rem' }}>Welcome to the Information Desk Portal.</p>
      </div>

      <div className="id-stats-grid">
        {statCards.map((card) => (
          <div
            className="stat-card-responsive hover-card"
            key={card.label}
            onClick={() => navigate(card.route, { state: card.state })}
          >
            <div className="stat-card-top">
              <div className="stat-card-icon-box" style={{ background: card.bg, color: card.color }}>
                {card.icon}
              </div>
              <div className="stat-card-text">
                <label className="stat-card-label" title={card.label}>{card.label}</label>
                <div className="stat-card-value">{card.value}</div>
              </div>
            </div>
            <p className="stat-card-sub" title={card.sub}>{card.sub}</p>
          </div>
        ))}
      </div>

      {/* ── Medication Adherence Trend (VikingsERP-Style AreaChart) ── */}
      <div className="id-card" style={{ marginTop: 24, minWidth: 0, width: '100%', boxSizing: 'border-box', overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
              CLINICAL TELEMETRY • ADHERENCE
            </span>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
              Medication Adherence Trend
            </h3>
            <p style={{ color: '#64748b', fontSize: '0.84rem', margin: '4px 0 0' }}>
              7-day movement of medication adherence — given on time vs. overdue / missed doses.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: '0.82rem', fontWeight: 600 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#16a34a' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e', display: 'inline-block', boxShadow: '0 0 8px rgba(34, 197, 94, 0.5)' }} />
              Given / Administered
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#dc2626' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
              Overdue / Missed
            </div>
          </div>
        </div>

        <div style={{ width: '100%', height: 300, minWidth: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={stats.adherenceTrend && stats.adherenceTrend.length > 0 ? stats.adherenceTrend : [{ date: '—', givenPct: 0, overduePct: 0 }]}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
            >
              <defs>
                <linearGradient id="adherenceGreenGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="overdueRedGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(226, 232, 240, 0.6)"} />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }} dy={8} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }} tickFormatter={(v) => `${v}%`} />
              <Tooltip
                contentStyle={{
                  background: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.94)',
                  backdropFilter: 'blur(12px)',
                  borderRadius: 10,
                  border: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid rgba(226, 232, 240, 0.9)',
                  boxShadow: isDark ? '0 10px 25px -4px rgba(0, 0, 0, 0.5)' : '0 10px 25px -4px rgba(15, 23, 42, 0.1)',
                  padding: '10px 14px',
                  color: isDark ? '#f8fafc' : '#0f172a'
                }}
                itemStyle={{ color: isDark ? '#f8fafc' : '#0f172a' }}
                labelStyle={{ color: isDark ? '#cbd5e1' : '#475569', fontWeight: 600 }}
                formatter={(value, name, item) => {
                  if (item?.payload?.noDueDoses || item?.payload?.noDoses) {
                    const upcoming = item?.payload?.pendingUpcoming || 0;
                    return name === 'givenPct'
                      ? [`100% (${upcoming > 0 ? `${upcoming} upcoming doses on track` : 'No doses scheduled'})`, 'Given / On Track']
                      : ['0%', 'Overdue / Missed'];
                  }
                  return [`${value}%`, name === 'givenPct' ? 'Given On Time' : 'Overdue / Missed'];
                }}
              />
              <Area
                type="monotone"
                dataKey="givenPct"
                stroke="#22c55e"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#adherenceGreenGradient)"
                dot={{ r: 4, fill: '#22c55e', strokeWidth: 2, stroke: '#fff' }}
                activeDot={{ r: 6, fill: '#22c55e', strokeWidth: 2, stroke: '#fff' }}
              />
              <Area
                type="monotone"
                dataKey="overduePct"
                stroke="#ef4444"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#overdueRedGradient)"
                dot={{ r: 3, fill: '#ef4444', strokeWidth: 2, stroke: '#fff' }}
                activeDot={{ r: 5, fill: '#ef4444', strokeWidth: 2, stroke: '#fff' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>


      <div className="id-charts-grid">
        <div className="id-card" style={{ marginBottom: 0 }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '1.1rem' }}>Admission Trend</h3>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: 24 }}>Track patient admissions over the week.</p>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <BarChart data={admissionTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? "rgba(255, 255, 255, 0.08)" : "#e2e8f0"} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }} />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f1f5f9' }}
                  contentStyle={{
                    background: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.94)',
                    backdropFilter: 'blur(12px)',
                    borderRadius: 8,
                    border: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : 'none',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                    color: isDark ? '#f8fafc' : '#0f172a'
                  }}
                  itemStyle={{ color: isDark ? '#f8fafc' : '#0f172a' }}
                />
                <defs>
                  <linearGradient id="admissionsBlueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#1d4ed8" stopOpacity={0.7} />
                  </linearGradient>
                </defs>
                <Bar dataKey="admissions" fill="url(#admissionsBlueGradient)" radius={[6, 6, 0, 0]} barSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="id-card">
          <h3 style={{ margin: '0 0 16px 0', fontSize: '1.1rem' }}>Patient Status Distribution</h3>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: 24 }}>Quick overview of patient current states.</p>
          <div style={{ width: '100%', height: 300, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={patientStatusData}
                  cx="50%"
                  cy="45%"
                  innerRadius={70}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                  stroke="none"
                >
                  {patientStatusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '0.85rem', paddingTop: '20px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
