import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { Pill, Calendar, User, FileText, ArrowRight, ShieldCheck, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePortalSync } from '../../hooks/usePortalSync';

export default function MyPrescriptions() {
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const meRes = await api.get('/patients/me');
      const pId = meRes.data.data.id;

      const presRes = await api.get('/prescriptions', { params: { patient_id: pId } });
      setPrescriptions(presRes.data.data || []);
    } catch (err) {
      console.error('Failed to load prescriptions:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  usePortalSync(['prescription:created', 'prescription:updated'], () => {
    fetchData(true);
  });

  const active = prescriptions.filter(p => p.status === 'active');
  const past = prescriptions.filter(p => p.status !== 'active' && p.status !== 'pending_encoding');

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', paddingBottom: 40 }}>
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--text-main, #f8fafc)' }}>
          Prescription Regimens
        </h2>
        <p style={{ margin: 0, color: 'var(--text-muted, #94a3b8)', fontSize: '0.9rem' }}>
          Your physician-issued prescriptions, dosing schedules, and drug therapy details.
        </p>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted, #94a3b8)' }}>
          <p>Loading your prescriptions...</p>
        </div>
      ) : (
        <>
          {/* Current Active Prescriptions */}
          <div style={{ marginBottom: 32 }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main, #f8fafc)', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileText size={18} color="#10b981" /> Current Active Prescriptions
            </h3>

            {active.length === 0 ? (
              <div className="id-card" style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted, #94a3b8)' }}>
                <Pill size={40} style={{ opacity: 0.3, margin: '0 auto 10px' }} />
                <h4 style={{ margin: '0 0 4px 0', color: 'var(--text-main, #f8fafc)' }}>No Active Prescriptions</h4>
                <p style={{ margin: 0, fontSize: '0.9rem' }}>You currently have no active inpatient or discharge medications.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {active.map((p) => {
                  const doctorName = p.doctor
                    ? `Dr. ${p.doctor.first_name || ''} ${p.doctor.last_name || ''}`.trim()
                    : 'Dr. Joy Romero-Salagubang';

                  return (
                    <div
                      key={p.id}
                      className="id-card"
                      style={{
                        padding: 20,
                        borderRadius: 12,
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        background: 'rgba(16, 185, 129, 0.03)'
                      }}
                    >
                      {/* Top Bar of Rx Card */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{
                            background: '#10b981',
                            color: 'white',
                            padding: '4px 12px',
                            borderRadius: 12,
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            textTransform: 'uppercase'
                          }}>
                            Active Regimen
                          </span>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main, #f8fafc)' }}>
                            Rx #{p.id}
                          </span>
                        </div>

                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={13} /> {new Date(p.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>

                      {/* Doctor Info */}
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: 'rgba(255, 255, 255, 0.03)',
                        marginBottom: 16
                      }}>
                        <User size={18} color="#38bdf8" />
                        <div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted, #94a3b8)', textTransform: 'uppercase', fontWeight: 600 }}>
                            Attending Physician
                          </div>
                          <div style={{ fontWeight: 600, color: 'var(--text-main, #f8fafc)', fontSize: '0.95rem' }}>
                            {doctorName}
                          </div>
                        </div>
                      </div>

                      {/* Clinical Notes */}
                      {p.notes && (
                        <div style={{
                          marginBottom: 16,
                          padding: '10px 14px',
                          borderRadius: 8,
                          background: 'rgba(59, 130, 246, 0.08)',
                          border: '1px solid rgba(59, 130, 246, 0.2)',
                          fontSize: '0.85rem',
                          color: '#38bdf8'
                        }}>
                          <strong>Doctor's Notes:</strong> {p.notes}
                        </div>
                      )}

                      {/* Prescribed Items */}
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 8 }}>
                          Prescribed Medication(s)
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {p.items?.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                padding: 14,
                                borderRadius: 8,
                                background: 'rgba(255, 255, 255, 0.03)',
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 10
                              }}
                            >
                              <div>
                                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main, #f8fafc)' }}>
                                  {item.medication_name} {item.dosage}
                                </div>
                                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted, #94a3b8)', marginTop: 2 }}>
                                  {item.frequency}x daily • Duration: {item.duration} • Route: {item.route || 'Oral'}
                                </div>
                                {item.instructions && (
                                  <div style={{ fontSize: '0.8rem', color: '#38bdf8', marginTop: 4 }}>
                                    💡 {item.instructions}
                                  </div>
                                )}
                              </div>

                              <Link
                                to="/patient/schedule"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  background: '#10b981',
                                  color: 'white',
                                  padding: '8px 14px',
                                  borderRadius: 6,
                                  textDecoration: 'none',
                                  fontSize: '0.85rem',
                                  fontWeight: 600,
                                  boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)'
                                }}
                              >
                                View Dose Schedule <ArrowRight size={14} />
                              </Link>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Past Prescriptions */}
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main, #f8fafc)', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Clock size={18} color="var(--text-muted, #94a3b8)" /> Past / Concluded Prescriptions
            </h3>

            {past.length === 0 ? (
              <p style={{ color: 'var(--text-muted, #94a3b8)', fontSize: '0.9rem' }}>No past prescriptions found.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {past.map((p) => (
                  <div
                    key={p.id}
                    className="id-card"
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                      opacity: 0.8
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--text-main, #f8fafc)', fontSize: '0.95rem' }}>
                        Rx #{p.id} • Dr. {p.doctor?.last_name || 'Romero-Salagubang'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)', marginTop: 2 }}>
                        {p.items?.length || 0} medication(s) • Concluded
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: 10,
                        background: 'rgba(255, 255, 255, 0.08)',
                        color: 'var(--text-muted, #94a3b8)',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        textTransform: 'uppercase'
                      }}>
                        {p.status}
                      </span>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted, #94a3b8)', marginTop: 3 }}>
                        {new Date(p.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
