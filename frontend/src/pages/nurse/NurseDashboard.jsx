import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Users, Pill, AlertTriangle, Clock, ShieldCheck, ClipboardCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePortalSync } from '../../hooks/usePortalSync';
import {
  isChargeNurseUser,
  getNursePositionLabel,
} from '../../utils/nurseRole';
import AtRiskPatientsWidget from '../../components/common/AtRiskPatientsWidget';

export default function NurseDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isChargeNurse = isChargeNurseUser(user);
  const positionLabel = getNursePositionLabel(user);

  const [stats, setStats] = useState(null);
  const [patients, setPatients] = useState([]);
  const [wardPatients, setWardPatients] = useState([]);

  const fetchOverview = useCallback(() => {
    const reqs = [
      api.get('/dashboard/overview'),
      api.get('/admissions', { params: { status: 'active_ward', all_ward: 'true' } }),
    ];
    if (isChargeNurse) {
      reqs.push(api.get('/admissions', { params: { status: 'active_ward', all_ward: 'true' } }));
    }
    Promise.all(reqs).then(([ovRes, admRes, wardRes]) => {
      setStats(ovRes.data.data);
      setPatients(admRes.data.data || []);
      if (wardRes) setWardPatients(wardRes.data.data || []);
    }).catch(console.error);
  }, [user, isChargeNurse]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  usePortalSync([
    'schedule:updated', 'prescription:created', 'prescription:updated',
    'admission:created', 'admission:discharged', 'admission:updated',
    'admission:room_transferred', 'admission:external_transferred', 'nurse_schedule:updated',
  ], () => {
    fetchOverview();
  });

  const pendingTransfers = wardPatients.filter((a) => a.status === 'pending_transfer').length;
  const activePatientCount = isChargeNurse ? wardPatients.length : patients.length;

  const statCards = [
    { label: 'Active Ward Patients', value: activePatientCount, icon: <Users size={20} />, bg: 'rgba(14, 165, 233, 0.14)', color: '#38bdf8' },
    { label: 'Upcoming Meds', value: stats?.today?.pending || 0, icon: <Clock size={20} />, bg: 'rgba(34, 197, 94, 0.14)', color: '#22c55e' },
    { label: 'Missed Doses', value: stats?.overdue_count || 0, icon: <AlertTriangle size={20} />, bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444' },
    { label: 'Completed Meds', value: stats?.today?.completed || 0, icon: <Pill size={20} />, bg: 'rgba(56, 189, 248, 0.14)', color: '#0ea5e9' },
  ];

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <div style={{ marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--admin-text, #0f172a)', margin: 0 }}>
            Welcome, {user?.first_name}
          </h2>
          <p style={{ color: '#64748b', margin: '4px 0 0 0', fontSize: '0.88rem' }}>
            Duty Position: <strong>{positionLabel}</strong> &bull; Here&apos;s your nursing overview for today.
          </p>
        </div>
      </div>

      {isChargeNurse && (
        <div
          className="id-card"
          style={{
            marginBottom: 20,
            padding: '16px 20px',
            borderLeft: '4px solid #7c3aed',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="stat-card-icon-box" style={{ background: 'rgba(124, 58, 237, 0.14)', color: '#8b5cf6' }}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text-main, #0f172a)' }}>
                Charge Nurse Ward Supervision
              </div>
              <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                {wardPatients.length} active inpatient{wardPatients.length === 1 ? '' : 's'} in ward
                {pendingTransfers > 0 ? ` • ${pendingTransfers} pending external transfer(s)` : ''}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="action-btn outline"
              onClick={() => navigate('/nurse/patients')}
              style={{ gap: 6, fontSize: '0.82rem' }}
            >
              <Users size={14} /> Manage Ward Patients
            </button>
            <button
              type="button"
              className="action-btn primary"
              onClick={() => navigate('/nurse/endorsement')}
              style={{ gap: 6, fontSize: '0.82rem', background: '#7c3aed' }}
            >
              <ClipboardCheck size={14} /> Shift Endorsement Sign-Off
            </button>
          </div>
        </div>
      )}

      <div className="nurse-stat-grid">
        {statCards.map(c => (
          <div className="nurse-stat-card hover-card" key={c.label}>
            <div className="nurse-stat-icon" style={{ background: c.bg, color: c.color }}>{c.icon}</div>
            <div className="nurse-stat-content">
              <h3>{c.value}</h3>
              <p title={c.label}>{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      <AtRiskPatientsWidget portalRole="nurse" limit={20} />
    </div>
  );
}
