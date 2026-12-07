import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import AutoScrollTable from './AutoScrollTable';
import {
  ShieldAlert, RefreshCw, Brain, Clock, Activity,
  ChevronRight, AlertTriangle, CheckCircle2
} from 'lucide-react';

const TIER_STYLES = {
  critical: {
    bg: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.35)',
    color: '#ef4444',
    bar: '#ef4444',
    label: 'Critical',
  },
  high: {
    bg: 'rgba(249, 115, 22, 0.14)',
    border: 'rgba(249, 115, 22, 0.35)',
    color: '#f97316',
    bar: '#f97316',
    label: 'High Risk',
  },
  moderate: {
    bg: 'rgba(234, 179, 8, 0.14)',
    border: 'rgba(234, 179, 8, 0.35)',
    color: '#eab308',
    bar: '#eab308',
    label: 'Moderate',
  },
  low: {
    bg: 'rgba(34, 197, 94, 0.12)',
    border: 'rgba(34, 197, 94, 0.3)',
    color: '#22c55e',
    bar: '#22c55e',
    label: 'Low Risk',
  },
};

function RiskBar({ value, color }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 105 }}>
      <div style={{
        flex: 1,
        height: 6,
        borderRadius: 999,
        background: 'rgba(148, 163, 184, 0.22)',
        overflow: 'hidden',
      }}>
        <div style={{
          width: `${Math.min(100, Math.max(4, value || 0))}%`,
          height: '100%',
          borderRadius: 999,
          background: color,
          transition: 'width 0.35s ease',
        }} />
      </div>
      <span style={{ fontSize: '0.78rem', fontWeight: 700, color, minWidth: 34, textAlign: 'right' }}>
        {value}%
      </span>
    </div>
  );
}

export default function AtRiskPatientsWidget({ portalRole = 'info_desk', limit = 20 }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retraining, setRetraining] = useState(false);
  const [scope, setScope] = useState('all'); // 'all' | 'admitted' | 'outpatient'
  const [showWeights, setShowWeights] = useState(false);

  const fetchRisks = useCallback(async (forceRefresh = false) => {
    try {
      if (forceRefresh) setRetraining(true);
      else setLoading(true);

      const res = await api.get('/analytics/risk-predictions', {
        params: {
          scope,
          limit,
          refresh: forceRefresh ? 'true' : undefined,
        },
      });
      setData(res.data?.data || null);
    } catch (err) {
      console.error('Failed to load predictive risk scores:', err);
    } finally {
      setLoading(false);
      setRetraining(false);
    }
  }, [scope, limit]);

  useEffect(() => {
    fetchRisks(false);
  }, [fetchRisks]);

  function handlePatientClick(patientId) {
    if (portalRole === 'doctor') navigate(`/doctor/patients/${patientId}`);
    else if (portalRole === 'info_desk') navigate(`/info-desk/patients/${patientId}`);
    else if (portalRole === 'admin') navigate(`/admin/patients/${patientId}`);
    else if (portalRole === 'nurse') navigate('/nurse/patients');
  }

  const summary = data?.summary || {};
  const patients = data?.patients || [];
  const metrics = summary.modelMetrics || {};

  return (
    <div className="id-card" style={{ marginBottom: 24 }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 14,
        marginBottom: 16,
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={{
              margin: 0,
              fontSize: '1.12rem',
              fontWeight: 700,
              color: 'var(--text-main, #0f172a)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              <ShieldAlert size={20} style={{ color: '#f97316' }} />
              At-Risk Patients (Predictive Non-Adherence &amp; Readmission)
            </h3>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '3px 10px',
              borderRadius: 999,
              fontSize: '0.72rem',
              fontWeight: 600,
              background: 'rgba(139, 92, 246, 0.14)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              color: '#a78bfa',
            }}>
              <Brain size={12} />
              Logistic ML + Clinical Hybrid
              {metrics.sampleSize ? ` · ${metrics.sampleSize} logs` : ''}
            </span>
          </div>
          <p style={{
            margin: '4px 0 0',
            fontSize: '0.84rem',
            color: 'var(--text-muted, #64748b)',
          }}>
            Flags high-risk patients <em>before</em> missed doses using MedicationLog delay patterns, dosing frequency (q4h/q6h vs OD), age, polypharmacy, and chronic conditions.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Scope toggle */}
          <div style={{
            display: 'inline-flex',
            background: 'rgba(148, 163, 184, 0.12)',
            padding: 3,
            borderRadius: 9,
            border: '1px solid rgba(148, 163, 184, 0.22)',
          }}>
            {[
              { key: 'all', label: 'All' },
              { key: 'admitted', label: 'Inpatient' },
              { key: 'discharged', label: 'Post-Discharge' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setScope(tab.key)}
                style={{
                  padding: '5px 11px',
                  borderRadius: 7,
                  border: 'none',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: scope === tab.key ? '#3b82f6' : 'transparent',
                  color: scope === tab.key ? '#ffffff' : 'var(--text-muted, #94a3b8)',
                  transition: 'all 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="action-btn outline"
            onClick={() => setShowWeights((prev) => !prev)}
            style={{ padding: '6px 12px', minHeight: 34, fontSize: '0.78rem' }}
          >
            <Activity size={14} /> {showWeights ? 'Hide Model Weights' : 'Model Insights'}
          </button>

          <button
            type="button"
            className="action-btn outline"
            onClick={() => fetchRisks(true)}
            disabled={retraining}
            style={{ padding: '6px 12px', minHeight: 34, fontSize: '0.78rem' }}
          >
            <RefreshCw size={14} style={retraining ? { animation: 'spin 1s linear infinite' } : {}} />
            {retraining ? 'Re-scoring...' : 'Re-score'}
          </button>
        </div>
      </div>

      {/* Summary KPI strip */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
        gap: 12,
        marginBottom: 16,
      }}>
        <div style={{
          padding: '12px 14px',
          borderRadius: 10,
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.22)',
        }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#ef4444', textTransform: 'uppercase' }}>Critical / High Risk</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main, #0f172a)', marginTop: 2 }}>
            {summary.highRiskCount ?? 0}
            <span style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-muted, #64748b)', marginLeft: 6 }}>
              ({summary.criticalCount ?? 0} critical)
            </span>
          </div>
        </div>
        <div style={{
          padding: '12px 14px',
          borderRadius: 10,
          background: 'rgba(249, 115, 22, 0.08)',
          border: '1px solid rgba(249, 115, 22, 0.22)',
        }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#f97316', textTransform: 'uppercase' }}>Moderate Risk</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main, #0f172a)', marginTop: 2 }}>
            {summary.moderateCount ?? 0}
            <span style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-muted, #64748b)', marginLeft: 6 }}>
              patients
            </span>
          </div>
        </div>
        <div style={{
          padding: '12px 14px',
          borderRadius: 10,
          background: 'rgba(59, 130, 246, 0.08)',
          border: '1px solid rgba(59, 130, 246, 0.22)',
        }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#3b82f6', textTransform: 'uppercase' }}>Mean Non-Adherence Risk</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main, #0f172a)', marginTop: 2 }}>
            {summary.avgNonAdherenceRisk ?? 0}%
          </div>
        </div>
        <div style={{
          padding: '12px 14px',
          borderRadius: 10,
          background: 'rgba(139, 92, 246, 0.08)',
          border: '1px solid rgba(139, 92, 246, 0.22)',
        }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#8b5cf6', textTransform: 'uppercase' }}>Mean Readmission Risk</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main, #0f172a)', marginTop: 2 }}>
            {summary.avgReadmissionRisk ?? 0}%
          </div>
        </div>
      </div>

      {/* Expandable ML Feature Weights Panel */}
      {showWeights && metrics.featureImportance?.length > 0 && (
        <div style={{
          padding: '14px 16px',
          borderRadius: 12,
          marginBottom: 16,
          background: 'rgba(139, 92, 246, 0.06)',
          border: '1px solid rgba(139, 92, 246, 0.22)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <strong style={{ fontSize: '0.84rem', color: 'var(--text-main, #0f172a)' }}>
              Learned Logistic Regression Coefficients ({metrics.modelType})
            </strong>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted, #64748b)' }}>
              Accuracy: <strong>{metrics.accuracy ?? '—'}%</strong> · Missed Recall: <strong>{metrics.recallOnMissed ?? '—'}%</strong> · Evaluated Doses: <strong>{metrics.sampleSize}</strong>
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {metrics.featureImportance.map((fw) => (
              <span
                key={fw.feature}
                style={{
                  padding: '4px 10px',
                  borderRadius: 8,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  background: 'rgba(148, 163, 184, 0.14)',
                  border: '1px solid rgba(148, 163, 184, 0.24)',
                  color: 'var(--text-main, #0f172a)',
                }}
              >
                {fw.label}: <span style={{ color: fw.weight >= 0 ? '#f97316' : '#22c55e' }}>{fw.weight >= 0 ? `+${fw.weight}` : fw.weight}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Ranked Table */}
      {loading ? (
        <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text-muted, #64748b)', fontSize: '0.9rem' }}>
          Computing predictive risk scores...
        </div>
      ) : patients.length === 0 ? (
        <div style={{ padding: '28px 16px', textAlign: 'center', color: '#22c55e', fontSize: '0.9rem' }}>
          <CheckCircle2 size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          No patients flagged in this cohort.
        </div>
      ) : (
        <AutoScrollTable itemsCount={patients.length} maxHeight={330}>
          <table className="id-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Cohort / Diagnosis</th>
                <th>Tier</th>
                <th>Non-Adherence Risk</th>
                <th>Readmission Risk</th>
                <th>Top Risk Drivers &amp; Action</th>
                <th style={{ textAlign: 'right' }}>Next Window</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => {
                const tier = TIER_STYLES[p.riskTier] || TIER_STYLES.low;
                return (
                  <tr
                    key={p.patientId}
                    onClick={() => handlePatientClick(p.patientId)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <div style={{ fontWeight: 700, color: 'var(--text-main, #0f172a)' }}>
                        {p.patientName}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted, #64748b)', marginTop: 2 }}>
                        {p.age !== null && p.age !== undefined ? `${p.age} yrs` : 'Age N/A'}
                        {p.missedDoses > 0 ? ` · ${p.missedDoses}/${p.totalEvaluatedDoses} missed` : ` · ${p.adherenceRate}% adh`}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main, #0f172a)' }}>
                        {p.isAdmitted ? `Room ${p.roomNumber}` : 'Discharged'}
                      </div>
                      <div style={{
                        fontSize: '0.75rem',
                        color: 'var(--text-muted, #64748b)',
                        maxWidth: 210,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }} title={p.diagnosis}>
                        {p.diagnosis}
                      </div>
                    </td>
                    <td>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 10px',
                        borderRadius: 999,
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        background: tier.bg,
                        border: `1px solid ${tier.border}`,
                        color: tier.color,
                        whiteSpace: 'nowrap',
                      }}>
                        {(p.riskTier === 'critical' || p.riskTier === 'high') && <AlertTriangle size={12} />}
                        {tier.label} ({p.riskScore})
                      </span>
                    </td>
                    <td>
                      <RiskBar value={p.nonAdherenceRisk} color={tier.bar} />
                    </td>
                    <td>
                      <RiskBar value={p.readmissionRisk} color={p.readmissionRisk >= 55 ? '#8b5cf6' : '#3b82f6'} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
                        {(p.riskFactors || []).slice(0, 3).map((factor, idx) => (
                          <span
                            key={idx}
                            style={{
                              fontSize: '0.71rem',
                              fontWeight: 600,
                              padding: '2px 7px',
                              borderRadius: 6,
                              background: 'rgba(148, 163, 184, 0.14)',
                              color: 'var(--text-main, #334155)',
                            }}
                          >
                            {factor}
                          </span>
                        ))}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted, #64748b)' }}>
                        {p.recommendation}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {p.nextDueDose ? (
                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Clock size={12} />
                            {p.nextDueDose.minutesUntilDue <= 0
                              ? 'Due Now'
                              : `in ${p.nextDueDose.minutesUntilDue}m`}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted, #64748b)' }}>
                            {p.nextDueDose.medicationName}
                          </div>
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted, #64748b)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          View <ChevronRight size={14} />
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </AutoScrollTable>
      )}
    </div>
  );
}
