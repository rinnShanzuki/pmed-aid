import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import {
  Users, Stethoscope, HeartPulse, Activity,
  TrendingUp, CalendarDays, FileText, ArrowUpRight
} from 'lucide-react';
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';

const PIE_COLORS = ['#22c55e', '#3b82f6', '#f43f5e'];

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [admissionView, setAdmissionView] = useState('monthly'); // 'daily', 'weekly', 'monthly'

  const fetchDashboard = useCallback(async (silent = false) => {
    try {
      const { data } = await api.get('/admin/dashboard');
      setStats(data.data);
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  usePortalSync(['schedule:updated', 'prescription:created', 'prescription:updated', 'admission:created', 'admission:discharged', 'consultation:completed'], () => {
    fetchDashboard(true);
  });

  if (loading) {
    return (
      <div className="empty-state">
        <Activity size={48} />
        <p>Loading dashboard...</p>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Patients',
      value: stats?.totalPatients ?? 0,
      sub: 'Total registered patients',
      icon: <Users size={20} />,
      bg: 'rgba(59, 130, 246, 0.14)',
      color: '#3b82f6',
    },
    {
      label: 'Active Patients',
      value: stats?.activePatients ?? 0,
      sub: 'Currently admitted patients',
      icon: <Activity size={20} />,
      bg: 'rgba(217, 70, 239, 0.14)',
      color: '#d946ef',
    },
    {
      label: 'Total Doctors',
      value: stats?.totalDoctors ?? 0,
      sub: 'Registered doctors',
      icon: <Stethoscope size={20} />,
      bg: 'rgba(34, 197, 94, 0.14)',
      color: '#22c55e',
    },
    {
      label: 'Total Nurses',
      value: stats?.totalNurses ?? 0,
      sub: 'Registered nurses',
      icon: <HeartPulse size={20} />,
      bg: 'rgba(249, 115, 22, 0.14)',
      color: '#f97316',
    },
  ];

  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#1e293b' }}>Top KPI Cards</h2>
      </div>

      {/* ── Stat Cards ── */}
      <div className="stats-grid">
        {statCards.map((card) => (
          <div className="stat-card-responsive hover-card" key={card.label}>
            <div className="stat-card-top">
              <div className="stat-card-icon-box" style={{ background: card.bg, color: card.color }}>
                {card.icon}
              </div>
              <div className="stat-card-text">
                <label className="stat-card-label" title={card.label}>{card.label}</label>
                <div className="stat-card-value">{card.value}</div>
              </div>
            </div>
            {card.sub && <p className="stat-card-sub" title={card.sub}>{card.sub}</p>}
          </div>
        ))}
      </div>

      <div style={{ margin: '32px 0 24px' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#1e293b' }}>Dashboard Charts</h2>
      </div>

      {/* ── Charts Grid ── */}
      <div className="charts-grid" style={{ gap: '24px' }}>
        
        {/* 1. Monthly Medication Adherence Trend */}
        <div className="chart-card">
          <h3>
            <TrendingUp size={16} style={{ display: 'inline', marginRight: 8, verticalAlign: 'text-bottom' }} />
            Monthly Medication Adherence Trend
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={stats?.adherenceTrend || []} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="adminAdherenceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(226, 232, 240, 0.6)" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} dy={6} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={(val) => `${val}%`} />
              <Tooltip
                contentStyle={{
                  background: 'rgba(255, 255, 255, 0.94)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(226, 232, 240, 0.9)',
                  borderRadius: 10,
                  boxShadow: '0 10px 25px -4px rgba(15, 23, 42, 0.1)',
                  padding: '10px 14px'
                }}
                itemStyle={{ color: '#2563eb' }}
                formatter={(val) => [`${val}%`, 'Adherence Rate']}
              />
              <Area
                type="monotone"
                dataKey="rate"
                stroke="#3b82f6"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#adminAdherenceGradient)"
                dot={{ fill: '#3b82f6', r: 4, strokeWidth: 2, stroke: '#fff' }}
                activeDot={{ r: 6, fill: '#3b82f6', strokeWidth: 2, stroke: '#fff' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* 2. Medication Status Distribution */}
        <div className="chart-card">
          <h3>
            <Activity size={16} style={{ display: 'inline', marginRight: 8, verticalAlign: 'text-bottom' }} />
            Medication Status Distribution
          </h3>
          <div style={{ display: 'flex', height: 300, alignItems: 'center' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats?.medicationDistribution || []}
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={110}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="none"
                >
                  {(stats?.medicationDistribution || []).map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                   formatter={(value) => `${value}%`}
                   contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                />
                <Legend verticalAlign="bottom" height={36} iconType="circle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Patient Traffic Trend (Consultations & Admissions) */}
        <div className="chart-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ margin: 0 }}>
                <CalendarDays size={16} style={{ display: 'inline', marginRight: 8, verticalAlign: 'text-bottom' }} />
                Hospital Patient Traffic Trend
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                Comparing Inpatient Consultations vs. Admissions
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                onClick={() => navigate('/admin/reports')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#3b82f6',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                In-Depth Reports <ArrowUpRight size={14} />
              </button>
              <div style={{ display: 'flex', gap: 6, background: 'var(--search-box-bg, #f1f5f9)', padding: 4, borderRadius: 8, border: '1px solid var(--admin-card-border, transparent)' }}>
                {['daily', 'weekly', 'monthly'].map(view => (
                  <button
                    key={view}
                    onClick={() => setAdmissionView(view)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: 'none',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: admissionView === view ? 'var(--admin-card-bg, #fff)' : 'transparent',
                      color: admissionView === view ? 'var(--admin-accent, #0f172a)' : 'var(--admin-text-muted, #64748b)',
                      boxShadow: admissionView === view ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                      textTransform: 'capitalize',
                      transition: 'all 0.2s'
                    }}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>
          </div>
          
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={stats?.patientInflowTrend?.[admissionView] || stats?.admissionTrend?.[admissionView] || []} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                cursor={{ fill: 'rgba(248, 250, 252, 0.5)' }}
                contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: '0.82rem', color: '#f8fafc' }}
              />
              <Legend verticalAlign="top" align="right" height={28} iconType="circle" wrapperStyle={{ fontSize: '0.78rem' }} />
              <Bar dataKey="consultations" name="Inpatient Consultations" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={32} />
              <Bar dataKey="admissions" name="Inpatient Admissions" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* 4. Medication Adherence Rate (Moved from KPI) */}
        <div className="chart-card" style={{ display: 'flex', flexDirection: 'column' }}>
          <h3 style={{ marginBottom: '8px' }}>
            <TrendingUp size={16} style={{ display: 'inline', marginRight: 8, verticalAlign: 'text-bottom' }} />
            Overall Medication Adherence
          </h3>
          <p style={{ margin: '0 0 24px 0', fontSize: '0.85rem', color: '#64748b' }}>
            Current tracking of patient adherence percentage.
          </p>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '24px', width: '100%' }}>
              <div style={{ flexShrink: 0, fontSize: '3.5rem', fontWeight: 800, color: 'var(--admin-text, #1e293b)' }}>
                {stats?.adherenceRate ?? 0}%
              </div>
              <div style={{ flex: '0 1 60%', minWidth: 0, height: 120 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats?.adherenceTrend || []}>
                    <Line type="monotone" dataKey="rate" stroke="#a855f7" strokeWidth={3} dot={{ fill: '#a855f7', r: 4 }} />
                    <YAxis domain={['dataMin - 10', 100]} hide />
                    <Tooltip
                      contentStyle={{ background: '#0f172a', border: 'none', borderRadius: 8, color: '#f8fafc' }}
                      itemStyle={{ color: '#c084fc' }}
                      formatter={(val) => [`${val}%`, 'Adherence']}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
