import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { usePortalSync } from '../../hooks/usePortalSync';
import { isChargeNurseUser, getAllowedNurseActivityContexts, NURSE_SHIFTS } from '../../utils/nurseRole';
import {
  ArrowLeft, RefreshCw, Search, Pill, Syringe, PackageCheck, Droplets,
  Activity, FlaskConical, ClipboardCheck, FileText, ShieldCheck, Layers, Stethoscope, BedDouble, X
} from 'lucide-react';

const ACTIVITY_TABS = [
  {
    key: 'all',
    label: 'All Activities',
    shortLabel: 'All',
    types: null, // matches everything
    roleContext: 'charge_nurse',
    chargeOnly: true,
    icon: Layers,
    color: '#7c3aed',
  },
  {
    key: 'oral_medication',
    label: 'Oral Medications',
    shortLabel: 'Oral Meds',
    types: ['oral_medication'],
    roleContext: 'medication_nurse',
    icon: Pill,
    color: '#2563eb',
  },
  {
    key: 'antibiotic_injection',
    label: 'Antibiotics / Injections',
    shortLabel: 'Injections',
    types: ['antibiotic_injection'],
    roleContext: 'medication_nurse',
    icon: Syringe,
    color: '#0284c7',
  },
  {
    key: 'basket_refill_check',
    label: '24-Hr Med Basket',
    shortLabel: 'Med Basket',
    types: ['basket_refill_check'],
    roleContext: 'medication_nurse',
    icon: PackageCheck,
    color: '#0d9488',
  },
  {
    key: 'iv_fluid',
    label: 'IV Fluids (Swero)',
    shortLabel: 'IV Fluids',
    types: ['iv_fluid_start', 'iv_fluid_replace'],
    roleContext: 'nursing_attendant',
    icon: Droplets,
    color: '#06b6d4',
  },
  {
    key: 'vital_signs',
    label: 'Vital Signs & I/O',
    shortLabel: 'Vitals & I/O',
    types: ['vital_signs'],
    roleContext: 'nursing_attendant',
    icon: Activity,
    color: '#10b981',
  },
  {
    key: 'lab_specimen',
    label: 'Lab Specimens',
    shortLabel: 'Labs',
    types: ['lab_specimen'],
    roleContext: 'nursing_attendant',
    icon: FlaskConical,
    color: '#f59e0b',
  },
  {
    key: 'order_carryout',
    label: "Doctor's Order Carry-Out",
    shortLabel: 'Orders',
    types: ['order_carryout'],
    roleContext: 'charge_nurse',
    chargeOnly: true,
    icon: ClipboardCheck,
    color: '#6366f1',
  },
  {
    key: 'dar_note',
    label: "Nurse's Notes (DAR)",
    shortLabel: 'DAR Notes',
    types: ['dar_note'],
    roleContext: 'charge_nurse',
    chargeOnly: true,
    icon: FileText,
    color: '#8b5cf6',
  },
  {
    key: 'shift_endorsement',
    label: 'Shift Endorsements',
    shortLabel: 'Endorsements',
    types: ['shift_endorsement'],
    roleContext: 'charge_nurse',
    chargeOnly: true,
    icon: ShieldCheck,
    color: '#ec4899',
  },
];

const TYPE_BADGE_LABELS = {
  oral_medication: 'Oral Medication Given',
  antibiotic_injection: 'Antibiotic / IV / IM Injection',
  basket_refill_check: '24-Hr Med Basket Check',
  iv_fluid_start: 'IV Fluid Started',
  iv_fluid_replace: 'IV Fluid Replaced',
  vital_signs: 'Vital Signs & I/O',
  lab_specimen: 'Lab Specimen / Collection',
  order_carryout: "Doctor's Order Carry-Out",
  dar_note: "Nurse's Note (DAR)",
  shift_endorsement: 'Shift Endorsement Sign-Off',
};

function toManilaYmd(dateValue) {
  if (!dateValue) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(dateValue));
}

function DetailPill({ label, value }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div style={{
      padding: '6px 10px',
      borderRadius: 8,
      background: 'var(--input-bg, rgba(255,255,255,0.04))',
      border: '1px solid var(--admin-card-border, #e2e8f0)',
      minWidth: 100,
    }}>
      <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.03em' }}>
        {label}
      </div>
      <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main, #0f172a)', marginTop: 2 }}>
        {value}
      </div>
    </div>
  );
}

function renderDetailedFields(log) {
  const d = (log.details && typeof log.details === 'object') ? log.details : {};
  const t = log.activity_type;

  if (t === 'oral_medication' || t === 'antibiotic_injection') {
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        <DetailPill label="Medication & Dosage" value={d.medication || log.title} />
        <DetailPill label="Route / Site" value={d.route_or_site} />
        <DetailPill label="Verified Via" value={d.verified_via} />
      </div>
    );
  }

  if (t === 'iv_fluid_start' || t === 'iv_fluid_replace') {
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        <DetailPill label="Action" value={t === 'iv_fluid_replace' ? 'Replaced Bottle' : 'Started Bottle'} />
        <DetailPill label="Bot. No." value={d.bottle_no} />
        <DetailPill label="Kind of Solution" value={d.fluid} />
        <DetailPill label="Volume" value={d.volume} />
        <DetailPill label="Gtts / Rate" value={d.rate} />
        <DetailPill label="Duration (Hrs)" value={d.target_hours} />
        <DetailPill label="Time Started" value={d.time_started} />
        <DetailPill label="Time Consumed" value={d.time_consumed} />
      </div>
    );
  }

  if (t === 'vital_signs') {
    const hasVitals = d.bp || d.pr || d.rr || d.temp || d.o2_sat || d.weight || d.diet;
    const hasIO = d.intake_oral || d.intake_iv || d.output_urine || d.output_stool || d.output_emesis;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        {hasVitals && (
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#10b981', marginBottom: 6 }}>
              Vital Signs &amp; Diet
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <DetailPill label="BP" value={d.bp} />
              <DetailPill label="PR" value={d.pr} />
              <DetailPill label="RR" value={d.rr} />
              <DetailPill label="Temp °C" value={d.temp} />
              <DetailPill label="O2 Sat %" value={d.o2_sat ? `${d.o2_sat}%` : ''} />
              <DetailPill label="Weight (kg)" value={d.weight} />
              <DetailPill label="Diet" value={d.diet} />
            </div>
          </div>
        )}
        {hasIO && (
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#0284c7', marginBottom: 6 }}>
              Intake &amp; Output (I/O)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <DetailPill label="Intake: Oral" value={d.intake_oral} />
              <DetailPill label="Intake: IV" value={d.intake_iv} />
              <DetailPill label="Output: Urine" value={d.output_urine} />
              <DetailPill label="Output: Stool" value={d.output_stool} />
              <DetailPill label="Output: Emesis" value={d.output_emesis} />
            </div>
          </div>
        )}
      </div>
    );
  }

  if (t === 'basket_refill_check') {
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        <DetailPill label="24-Hour Basket Status" value={d.basket_status || log.title} />
      </div>
    );
  }

  if (t === 'dar_note') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10, padding: '10px 12px', borderRadius: 8, background: 'var(--input-bg, rgba(255,255,255,0.03))', border: '1px solid var(--admin-card-border, #e2e8f0)', fontSize: '0.84rem' }}>
        {d.data && <div><strong style={{ color: '#8b5cf6' }}>D — Data:</strong> {d.data}</div>}
        {d.assessment && <div><strong style={{ color: '#8b5cf6' }}>A — Assessment / Action:</strong> {d.assessment}</div>}
        {d.result && <div><strong style={{ color: '#8b5cf6' }}>R — Result / Response:</strong> {d.result}</div>}
      </div>
    );
  }

  const extraEntries = Object.entries(d).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (extraEntries.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
      {extraEntries.map(([k, v]) => (
        <DetailPill key={k} label={k.replace(/_/g, ' ')} value={String(v)} />
      ))}
    </div>
  );
}

export default function PatientActivityLogs() {
  const { admissionId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isChargeNurse = isChargeNurseUser(user);
  const allowedContexts = getAllowedNurseActivityContexts(user);

  const visibleTabs = useMemo(() => {
    if (isChargeNurse) return ACTIVITY_TABS;
    return ACTIVITY_TABS.filter((tab) => !tab.chargeOnly && allowedContexts.includes(tab.roleContext));
  }, [isChargeNurse, allowedContexts]);

  const [activeTab, setActiveTab] = useState('');
  const [admission, setAdmission] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [shiftFilter, setShiftFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (visibleTabs.length === 0) {
      setActiveTab('');
      return;
    }
    if (!visibleTabs.some((t) => t.key === activeTab)) {
      setActiveTab(visibleTabs[0].key);
    }
  }, [visibleTabs, activeTab]);

  const fetchData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const [admRes, actRes] = await Promise.all([
        api.get(`/admissions/${admissionId}`),
        api.get('/nursing-activities', { params: { admission_id: admissionId } }),
      ]);
      setAdmission(admRes.data?.data || null);
      setLogs(actRes.data?.data || []);
    } catch (err) {
      console.error('Failed to load patient activity logs:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [admissionId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  usePortalSync(['nursing_activity:created', 'admission:updated', 'admission:room_transferred', 'admission:external_transferred'], () => {
    fetchData(true);
  });

  // Compute badge counts per visible tab (respecting shiftFilter and dateFilter)
  const scopedLogs = useMemo(() => {
    return logs.filter((l) => {
      if (shiftFilter !== 'all' && l.shift !== shiftFilter) return false;
      if (dateFilter && toManilaYmd(l.performed_at) !== dateFilter) return false;
      return true;
    });
  }, [logs, shiftFilter, dateFilter]);

  const tabCounts = useMemo(() => {
    const counts = {};
    for (const tab of visibleTabs) {
      counts[tab.key] = tab.types === null
        ? scopedLogs.length
        : scopedLogs.filter((l) => tab.types.includes(l.activity_type)).length;
    }
    return counts;
  }, [visibleTabs, scopedLogs]);

  const currentTabMeta = visibleTabs.find((t) => t.key === activeTab) || null;

  const filteredLogs = useMemo(() => {
    if (!currentTabMeta) return [];
    return scopedLogs.filter((l) => {
      if (currentTabMeta.types !== null && !currentTabMeta.types.includes(l.activity_type)) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const performer = `${l.performedBy?.first_name || ''} ${l.performedBy?.last_name || ''}`.toLowerCase();
      const detailsText = l.details ? JSON.stringify(l.details).toLowerCase() : '';
      return (
        (l.title || '').toLowerCase().includes(q)
        || (l.notes || '').toLowerCase().includes(q)
        || performer.includes(q)
        || detailsText.includes(q)
        || (TYPE_BADGE_LABELS[l.activity_type] || '').toLowerCase().includes(q)
      );
    });
  }, [scopedLogs, currentTabMeta, search]);

  const patientName = admission?.patient
    ? `${admission.patient.first_name || ''} ${admission.patient.last_name || ''}`.trim()
    : `Admission #${admissionId}`;

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <button
          type="button"
          className="action-btn outline"
          onClick={() => navigate('/nurse/patients')}
          style={{ gap: 6, fontSize: '0.84rem' }}
        >
          <ArrowLeft size={15} /> Back to Ward Patients
        </button>
        <button
          type="button"
          className="action-btn outline"
          onClick={() => fetchData(true)}
          disabled={refreshing}
          style={{ gap: 6, fontSize: '0.84rem' }}
        >
          <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Patient Banner */}
      <div className="id-card" style={{ marginBottom: 18, padding: '18px 22px', borderLeft: '4px solid #3b82f6' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#3b82f6' }}>
              Patient Nursing &amp; NA Activity Records
            </div>
            <h2 style={{ margin: '4px 0 6px', fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-main, #0f172a)' }}>
              {patientName}
            </h2>
            {admission && (
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: '0.84rem', color: '#64748b' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <BedDouble size={14} color="#3b82f6" />
                  <strong>{admission.room?.room_number || 'Unassigned'}</strong>
                  {admission.bed?.bed_number ? ` • ${admission.bed.bed_number}` : ''}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Stethoscope size={14} color="#0284c7" />
                  {admission.doctor ? `Dr. ${admission.doctor.first_name} ${admission.doctor.last_name}` : 'No Attending Doctor'}
                </span>
                {admission.diagnosis && (
                  <span>Diagnosis: <strong>{admission.diagnosis}</strong></span>
                )}
              </div>
            )}
          </div>

          <span className={`badge ${isChargeNurse ? 'active' : 'pending'}`} style={{ fontSize: '0.78rem' }}>
            {isChargeNurse ? 'Charge Nurse View (All Activity Tabs)' : 'Filtered by Active Shift Role'}
          </span>
        </div>
      </div>

      {/* Main Content Card */}
      {visibleTabs.length === 0 ? (
        <div className="id-card" style={{ textAlign: 'center', padding: '44px 24px' }}>
          <h3 style={{ margin: '0 0 8px', color: 'var(--text-main, #0f172a)' }}>Shift Duty Not Activated</h3>
          <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: '0.9rem' }}>
            Activate your shift duty and select your role(s) in <strong>My Duty Schedule</strong> to view role-specific patient activity logs.
          </p>
          <button type="button" className="action-btn primary" onClick={() => navigate('/nurse/schedule')}>
            Go to My Duty Schedule
          </button>
        </div>
      ) : (
        <div className="id-card" style={{ padding: '18px 20px' }}>
          {/* Role-Based Activity Tabs (single row) */}
          <div style={{
            display: 'flex',
            gap: 6,
            flexWrap: 'nowrap',
            overflowX: 'auto',
            scrollbarWidth: 'thin',
            paddingBottom: 12,
            marginBottom: 14,
            borderBottom: '1px solid var(--admin-card-border, #e2e8f0)',
          }}>
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.key === activeTab;
              return (
                <button
                  key={tab.key}
                  type="button"
                  title={tab.label}
                  onClick={() => setActiveTab(tab.key)}
                  className={isActive ? 'action-btn primary' : 'action-btn outline'}
                  style={{
                    gap: 5,
                    fontSize: '0.76rem',
                    padding: '6px 9px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    ...(isActive ? { background: tab.color, borderColor: tab.color } : {}),
                  }}
                >
                  <Icon size={13} />
                  <span>{tab.shortLabel || tab.label}</span>
                  <span style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '1px 5px',
                    borderRadius: 999,
                    background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(148,163,184,0.18)',
                  }}>
                    {tabCounts[tab.key] || 0}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search, Date & Shift Filter Bar */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 380, minWidth: 0 }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search nurse, medication, IV fluid, vitals, or remarks..."
                style={{
                  width: '100%',
                  padding: '9px 32px 9px 36px',
                  borderRadius: 8,
                  border: '1px solid var(--admin-card-border, #e2e8f0)',
                  background: 'var(--search-box-bg, #f8fafc)',
                  color: 'var(--text-main, #0f172a)',
                  fontSize: '0.88rem',
                  boxSizing: 'border-box',
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  title="Clear search"
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0, display: 'flex' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter logs by date"
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--admin-card-border, #cbd5e1)',
                  background: 'var(--input-bg, #fff)',
                  color: 'var(--text-main, #0f172a)',
                  fontSize: '0.86rem',
                  maxWidth: '100%',
                }}
              />
              {dateFilter && (
                <button
                  type="button"
                  className="action-btn outline"
                  onClick={() => setDateFilter('')}
                  style={{ padding: '7px 10px', fontSize: '0.8rem', gap: 4 }}
                  title="Clear date filter"
                >
                  <X size={13} /> Clear
                </button>
              )}
            </div>

            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              style={{
                padding: '9px 12px',
                borderRadius: 8,
                border: '1px solid var(--admin-card-border, #cbd5e1)',
                background: 'var(--input-bg, #fff)',
                color: 'var(--text-main, #0f172a)',
                fontSize: '0.86rem',
              }}
            >
              <option value="all">All Shifts</option>
              {NURSE_SHIFTS.map((sh) => (
                <option key={sh.value} value={sh.value}>{sh.shortLabel}</option>
              ))}
            </select>
          </div>

          {/* Detailed Activity Records */}
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>Loading activity records...</div>
          ) : filteredLogs.length === 0 ? (
            <div style={{ padding: 42, textAlign: 'center', color: '#94a3b8', background: 'var(--search-box-bg, #f8fafc)', borderRadius: 10 }}>
              {(search || dateFilter || shiftFilter !== 'all')
                ? `No ${(currentTabMeta?.label || 'activity').toLowerCase()} records matched your current search/filter.`
                : `No ${(currentTabMeta?.label || 'activity').toLowerCase()} records logged yet for this patient.`}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 10,
                    background: 'var(--search-box-bg, #f8fafc)',
                    border: '1px solid var(--admin-card-border, #e2e8f0)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: 'rgba(59, 130, 246, 0.12)',
                          color: '#2563eb',
                        }}>
                          {TYPE_BADGE_LABELS[log.activity_type] || log.activity_type?.replace(/_/g, ' ')}
                        </span>
                        <strong style={{ fontSize: '0.96rem', color: 'var(--text-main, #0f172a)' }}>
                          {log.title || TYPE_BADGE_LABELS[log.activity_type] || 'Nursing Activity'}
                        </strong>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 4 }}>
                        Shift: <strong>{log.shift?.toUpperCase() || 'N/A'}</strong> &bull; {new Date(log.performed_at).toLocaleString()}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#2563eb' }}>
                        {log.performedBy?.first_name} {log.performedBy?.last_name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'capitalize' }}>
                        {log.staff_role_context?.replace(/_/g, ' ')}
                      </div>
                    </div>
                  </div>

                  {renderDetailedFields(log)}

                  {log.notes && (
                    <div style={{
                      marginTop: 10,
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(148, 163, 184, 0.08)',
                      fontSize: '0.82rem',
                      color: 'var(--text-main, #334155)',
                    }}>
                      <strong style={{ color: '#64748b', fontSize: '0.74rem', textTransform: 'uppercase', marginRight: 6 }}>
                        Remarks:
                      </strong>
                      {log.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
