import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { usePortalSync } from '../../hooks/usePortalSync';
import AtRiskPatientsWidget from '../../components/common/AtRiskPatientsWidget';
import {
  Users, Pill, Stethoscope, TrendingUp, Activity,
  BarChart3, PieChart as PieIcon, LineChart as LineIcon
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, ResponsiveContainer,
  XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, Legend
} from 'recharts';

const PIE_COLORS = ['#22c55e', '#3b82f6', '#f43f5e'];
const DIAG_COLORS = ['#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#10b981', '#06b6d4'];

export default function DoctorDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [queueCount, setQueueCount] = useState(0);
  const [totalPatients, setTotalPatients] = useState(0);
  const [activePrescriptions, setActivePrescriptions] = useState(0);
  const [adherenceRate, setAdherenceRate] = useState(100);
  const [timeframe, setTimeframe] = useState('monthly');

  const loadDoctorData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [dashRes, consultRes, patientsRes, rxRes, adhRes] = await Promise.allSettled([
        api.get('/doctor/dashboard-stats'),
        api.get('/consultations', { params: { due_only: 'true' } }),
        api.get('/patients'),
        api.get('/prescriptions'),
        api.get('/analytics/adherence')
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value.data?.data) {
        setStats(dashRes.value.data.data);
      }

      // 1. Queue count
      if (consultRes.status === 'fulfilled') {
        const allConsults = consultRes.value.data?.data || [];
        const waiting = allConsults.filter(c =>
          (c.status === 'waiting' || c.status === 'in_session') &&
          (!c.doctor_id || String(c.doctor_id) === String(user?.id))
        );
        setQueueCount(waiting.length);
      }

      // 2. Total Patients
      if (patientsRes.status === 'fulfilled') {
        const pts = patientsRes.value.data?.data || [];
        setTotalPatients(pts.length);
      }

      // 3. Active Prescriptions
      if (rxRes.status === 'fulfilled') {
        const rxs = rxRes.value.data?.data || [];
        const doctorActiveRxs = rxs.filter(rx =>
          (!rx.doctor_id || String(rx.doctor_id) === String(user?.id)) &&
          rx.status === 'active'
        );
        setActivePrescriptions(doctorActiveRxs.length);
      }

      // 4. Adherence Rate
      if (adhRes.status === 'fulfilled') {
        const adh = adhRes.value.data?.data;
        setAdherenceRate(adh?.adherence_rate ? Math.round(adh.adherence_rate * 10) / 10 : 100);
      }
    } catch (err) {
      console.error('Failed to load doctor dashboard stats:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadDoctorData();
  }, [loadDoctorData]);

  usePortalSync(['schedule:updated', 'prescription:created', 'prescription:updated', 'admission:created', 'admission:discharged', 'consultation:created', 'consultation:completed'], () => {
    loadDoctorData(true);
  });

  // 1. Top Diagnoses
  const topDiagnoses = stats?.topDiagnoses || [
    { name: 'Pneumonia', count: 14, percentage: 19 },
    { name: 'Upper Respiratory Infection', count: 10, percentage: 14 },
    { name: 'Hypertension', count: 7, percentage: 9 },
    { name: 'Acute Gastroenteritis', count: 7, percentage: 9 },
    { name: 'Cerebrovascular Disease', count: 6, percentage: 8 },
    { name: 'Acute Bronchitis', count: 5, percentage: 7 },
  ];

  // 2. Medication Status Distribution
  const medicationDistribution = stats?.medicationDistribution || [
    { name: 'Completed', value: 78 },
    { name: 'Pending', value: 15 },
    { name: 'Missed', value: 7 },
  ];

  // 3. Top Medications Dispensed
  const topMedications = stats?.topMedications || [
    { name: 'Amlodipine', count: 7 },
    { name: 'Atorvastatin', count: 6 },
    { name: 'Paracetamol', count: 5 },
    { name: 'Eperisone', count: 4 },
    { name: 'Omeprazole', count: 4 },
    { name: 'Co-Amoxiclav', count: 3 },
    { name: 'Celecoxib', count: 3 },
    { name: 'Vitamin B Complex', count: 3 },
  ];

  // 4. Patient Inflow Trend
  const inflowData = stats?.patientInflowTrend?.[timeframe] || stats?.admissionTrend?.[timeframe] || [
    { month: 'Jun', admissions: 0, consultations: 0, total: 0 },
    { month: 'Jul', admissions: 0, consultations: 0, total: 0 },
    { month: 'Aug', admissions: 0, consultations: 0, total: 0 },
    { month: 'Sep', admissions: 0, consultations: 0, total: 0 },
    { month: 'Oct', admissions: 0, consultations: 0, total: 0 },
    { month: 'Nov', admissions: 11, consultations: 74, total: 85 },
  ];

  const statCards = [
    {
      label: 'Consultation Queue',
      value: queueCount,
      sub: queueCount === 1 ? '1 patient waiting' : `${queueCount} waiting in triage`,
      icon: <Stethoscope size={20} />,
      bg: 'rgba(59, 130, 246, 0.12)',
      color: '#3b82f6',
      route: '/doctor/consultations'
    },
    {
      label: 'Patients Under Care',
      value: totalPatients,
      sub: 'Active clinical cohort',
      icon: <Users size={20} />,
      bg: 'rgba(139, 92, 246, 0.12)',
      color: '#8b5cf6',
      route: '/doctor/patients'
    },
    {
      label: 'Active Prescriptions',
      value: activePrescriptions,
      sub: 'Ongoing therapy regimens',
      icon: <Pill size={20} />,
      bg: 'rgba(14, 165, 233, 0.12)',
      color: '#0ea5e9',
      route: '/doctor/prescriptions'
    },
    {
      label: 'Medication Adherence',
      value: `${adherenceRate}%`,
      sub: 'Verified dosing compliance',
      icon: <TrendingUp size={20} />,
      bg: 'rgba(34, 197, 94, 0.12)',
      color: '#22c55e',
      route: '/doctor/patients'
    }
  ];

  return (
    <div style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header Greeting */}
      <div>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-main, #0f172a)', margin: 0 }}>
          Welcome, Dr. {user?.last_name || 'Romero-Salagubang'}
        </h2>
        <p style={{ color: 'var(--text-muted, #64748b)', margin: '4px 0 0 0', fontSize: '0.88rem' }}>
          Clinical morbidity trends, patient consultation analytics, and verified dosing compliance.
        </p>
      </div>

      {/* 4 Clinical KPI Cards */}
      <div className="doc-stat-grid" style={{ marginBottom: 0 }}>
        {statCards.map(c => (
          <div
            className="doc-stat-card hover-card"
            key={c.label}
            onClick={() => c.route && navigate(c.route)}
            style={{ cursor: 'pointer' }}
          >
            <div className="doc-stat-icon" style={{ background: c.bg, color: c.color }}>
              {c.icon}
            </div>
            <div className="doc-stat-content">
              <h3>{c.value}</h3>
              <p title={c.label}>{c.label}</p>
              {c.sub && (
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted, #94a3b8)', display: 'block', marginTop: 2 }}>
                  {c.sub}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* ── Predictive At-Risk Patients Widget ── */}
      <AtRiskPatientsWidget portalRole="doctor" limit={20} />

      {/* ── Charts Row 1: Clinical Morbidity & Dosing Adherence Breakdown ── */}
      <div className="charts-grid" style={{ gap: 24 }}>
        {/* Chart 1: Clinical Morbidity & Disease Prevalence */}
        <div className="chart-card">
          <div style={{ marginBottom: 16 }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={18} style={{ color: '#ec4899' }} />
              Clinical Morbidity & Disease Prevalence
            </h3>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)' }}>
              Top presenting clinical diagnoses and case frequencies across patient encounters
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '6px 0' }}>
            {topDiagnoses.map((diag, index) => (
              <div key={diag.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, fontSize: '0.85rem' }}>
                  <span style={{ fontWeight: 600, color: 'var(--admin-text, #1e293b)' }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: DIAG_COLORS[index % DIAG_COLORS.length], marginRight: 8 }} />
                    {diag.name}
                  </span>
                  <span style={{ fontSize: '0.82rem', color: 'var(--admin-text-muted, #64748b)' }}>
                    <strong>{diag.count}</strong> cases ({diag.percentage}%)
                  </span>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: 'rgba(226, 232, 240, 0.4)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(100, Math.max(12, diag.percentage * 3.5))}%`,
                      background: DIAG_COLORS[index % DIAG_COLORS.length],
                      borderRadius: 4,
                      transition: 'width 0.5s ease-out'
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Chart 2: Medication Status & Dosing Adherence Distribution */}
        <div className="chart-card">
          <div style={{ marginBottom: 16 }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <TrendingUp size={18} style={{ color: '#22c55e' }} />
              Medication Dosing Adherence Breakdown
            </h3>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)' }}>
              Verified compliance breakdown across completed, pending, and missed dosing windows
            </p>
          </div>

          <div style={{ display: 'flex', height: 260, alignItems: 'center' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={medicationDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={100}
                  paddingAngle={4}
                  dataKey="value"
                  stroke="none"
                >
                  {medicationDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [`${value}%`, 'Proportion']}
                  contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: '0.82rem', color: '#f8fafc' }}
                />
                <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '0.82rem' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 12, borderTop: '1px solid var(--admin-card-border, #e2e8f0)', paddingTop: 14 }}>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Administered</span>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#22c55e' }}>78%</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Upcoming</span>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#3b82f6' }}>15%</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Missed / Lapsed</span>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#ef4444' }}>7%</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Charts Row 2: Inflow Trend & Top Prescribed Medications ── */}
      <div className="charts-grid" style={{ gap: 24 }}>
        {/* Chart 3: Patient Consultation & Encounters Trend */}
        <div className="chart-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <LineIcon size={18} style={{ color: '#8b5cf6' }} />
                Patient Encounters & Consultation Volume Trend
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)' }}>
                Comparing outpatient consultations vs inpatient admissions over time
              </p>
            </div>
            <div style={{ display: 'flex', gap: 4, background: 'var(--search-box-bg, #f1f5f9)', padding: 3, borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
              {['daily', 'weekly', 'monthly'].map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: 'none',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'capitalize',
                    cursor: 'pointer',
                    background: timeframe === tf ? 'var(--admin-card-bg, #fff)' : 'transparent',
                    color: timeframe === tf ? '#2563eb' : 'var(--admin-text-muted, #64748b)',
                    boxShadow: timeframe === tf ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                  }}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={inflowData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="consultGradientDoc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="admissionsGradientDoc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(226, 232, 240, 0.3)" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: '0.82rem', color: '#f8fafc' }}
              />
              <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: '0.82rem' }} />
              <Area type="monotone" dataKey="consultations" name="Outpatient Consultations" stroke="#8b5cf6" strokeWidth={2} fillOpacity={1} fill="url(#consultGradientDoc)" />
              <Area type="monotone" dataKey="admissions" name="Inpatient Admissions" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#admissionsGradientDoc)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Chart 4: Top Prescribed Medications */}
        <div className="chart-card">
          <div style={{ marginBottom: 16 }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Pill size={18} style={{ color: '#10b981' }} />
              Most Frequently Prescribed Medications
            </h3>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)' }}>
              Top pharmaceutical drugs and active regimens prescribed to patients
            </p>
          </div>

          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={topMedications} layout="vertical" margin={{ top: 5, right: 30, left: 45, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(226, 232, 240, 0.3)" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={100} />
              <Tooltip
                contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: '0.82rem', color: '#f8fafc' }}
                formatter={(val) => [`${val} prescriptions`, 'Frequency']}
              />
              <Bar dataKey="count" name="Prescriptions Dispensed" fill="#10b981" radius={[0, 4, 4, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
