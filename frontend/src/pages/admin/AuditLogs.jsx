import { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  ShieldCheck, Search, Filter, Calendar, Eye, X,
  Activity, Clock, UserCheck, FileText, Terminal, AlertTriangle
} from 'lucide-react';
import Pagination from '../../components/common/Pagination';

const ACTION_BADGES = {
  // Auth
  login: { label: 'Login', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)' },
  logout: { label: 'Logout', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.15)' },
  user_registered: { label: 'User Created', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.15)' },
  user_updated: { label: 'User Updated', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)' },
  
  // Clinical / Consultation
  consultation_created: { label: 'Consultation Initiated', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.15)' },
  consultation_completed: { label: 'Consultation Done', color: '#10b981', bg: 'rgba(16, 185, 129, 0.15)' },
  consultation_updated: { label: 'Diagnosis Updated', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)' },
  
  // Admissions
  admission_created: { label: 'Patient Admitted', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.15)' },
  admission_updated: { label: 'Admission Updated', color: '#eab308', bg: 'rgba(234, 179, 8, 0.15)' },
  discharge_requested: { label: 'Discharge Order', color: '#f97316', bg: 'rgba(249, 115, 22, 0.15)' },
  patient_discharged: { label: 'Discharge Finalized', color: '#14b8a6', bg: 'rgba(20, 184, 166, 0.15)' },
  
  // Prescriptions & Meds
  prescription_created: { label: 'Rx Prescribed', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.15)' },
  prescription_handed_over: { label: 'Rx Handed Over', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.15)' },
  medication_dispensed: { label: 'Medication Dispensed', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.15)' },
  medication_restocked: { label: 'Pharmacy Restock', color: '#10b981', bg: 'rgba(16, 185, 129, 0.15)' },
  medication_administered: { label: 'Med Administered', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.15)' },
  
  // QR & Patient
  patient_created: { label: 'Patient Registered', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.15)' },
  patient_registered: { label: 'Patient Registered', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.15)' },
  patient_status_updated: { label: 'Patient Updated', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)' },
  qr_generated: { label: 'QR Generated', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.15)' },
  qr_bound: { label: 'QR Bound', color: '#10b981', bg: 'rgba(16, 185, 129, 0.15)' },
  qr_unbound: { label: 'QR Unbound', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.15)' },
  qr_revoked: { label: 'QR Revoked', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.15)' },
};

function formatDetailLabel(key) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase())
    .replace(/\bId\b/g, 'ID');
}

function AuditDetailValue({ value }) {
  if (value === null || value === undefined || value === '') return <span>—</span>;
  if (typeof value === 'boolean') return <span>{value ? 'Yes' : 'No'}</span>;

  if (Array.isArray(value)) {
    if (value.length === 0) return <span>—</span>;
    return (
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {value.map((item, index) => (
          <li key={index}><AuditDetailValue value={item} /></li>
        ))}
      </ul>
    );
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) return <span>—</span>;
    return (
      <dl style={{ display: 'grid', gap: 8, margin: 0 }}>
        {entries.map(([key, nestedValue]) => (
          <div key={key}>
            <dt style={{
              color: 'var(--admin-text-muted, #64748b)',
              fontSize: '0.75rem',
              fontWeight: 700,
              marginBottom: 3
            }}>
              {formatDetailLabel(key)}
            </dt>
            <dd style={{ margin: 0 }}>
              <AuditDetailValue value={nestedValue} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  return <span>{String(value)}</span>;
}

function getAuditDetails(details) {
  if (typeof details !== 'string') return details;
  try {
    return JSON.parse(details);
  } catch {
    return details;
  }
}

function AuditDetails({ details: rawDetails }) {
  const details = getAuditDetails(rawDetails);
  const entries = details && typeof details === 'object' && !Array.isArray(details)
    ? Object.entries(details)
    : details === null || details === undefined || details === ''
      ? []
      : [['value', details]];

  if (entries.length === 0) {
    return (
      <p style={{
        color: 'var(--admin-text-muted, #64748b)',
        background: 'var(--admin-bg, #f0f4f8)',
        border: '1px solid var(--admin-card-border, #e2e8f0)',
        borderRadius: 8,
        margin: 0,
        padding: 14
      }}>
        No additional event details were recorded.
      </p>
    );
  }

  return (
    <dl style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
      gap: 10,
      margin: 0,
      maxHeight: 280,
      overflowY: 'auto',
      padding: 12,
      background: 'var(--admin-bg, #f0f4f8)',
      border: '1px solid var(--admin-card-border, #e2e8f0)',
      borderRadius: 8
    }}>
      {entries.map(([key, value]) => (
        <div key={key} style={{
          minWidth: 0,
          padding: 10,
          background: 'var(--admin-card-bg, #ffffff)',
          border: '1px solid var(--admin-card-border, #e2e8f0)',
          borderRadius: 6
        }}>
          <dt style={{
            color: 'var(--admin-text-muted, #64748b)',
            fontSize: '0.75rem',
            fontWeight: 700,
            marginBottom: 5
          }}>
            {formatDetailLabel(key)}
          </dt>
          <dd style={{
            color: 'var(--admin-text, #1e293b)',
            fontSize: '0.88rem',
            lineHeight: 1.5,
            margin: 0,
            overflowWrap: 'anywhere'
          }}>
            <AuditDetailValue value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ totalLogs: 0, todayLogs: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionCategory, setActionCategory] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  const [currentPage, setCurrentPage] = useState(1);
  const [totalLogsCount, setTotalLogsCount] = useState(0);
  const itemsPerPage = 7;

  const [selectedLog, setSelectedLog] = useState(null);

  async function fetchAuditLogs() {
    try {
      setLoading(true);
      const params = {
        page: currentPage,
        limit: itemsPerPage,
        search
      };
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (actionCategory !== 'all') {
        params.entity_type = actionCategory;
      }

      const { data } = await api.get('/admin/audit-logs', { params });
      if (data.success) {
        setLogs(data.data.logs || []);
        setTotalLogsCount(data.data.total || 0);
        if (data.data.summary) {
          setSummary(data.data.summary);
        }
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAuditLogs();
  }, [currentPage, actionCategory, startDate, endDate]);

  // Debounced search reset to page 1
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(1);
      fetchAuditLogs();
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  function formatTimestamp(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  }

  function getBadge(action) {
    const found = ACTION_BADGES[action];
    if (found) {
      return (
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 10px',
          borderRadius: 8,
          fontSize: '0.78rem',
          fontWeight: 600,
          background: found.bg,
          color: found.color,
          border: `1px solid ${found.color}33`,
          whiteSpace: 'nowrap'
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: found.color }} />
          {found.label}
        </span>
      );
    }
    // Fallback
    const formatted = (action || '').replace(/_/g, ' ');
    return (
      <span style={{
        padding: '4px 10px',
        borderRadius: 8,
        fontSize: '0.78rem',
        fontWeight: 600,
        background: 'rgba(148, 163, 184, 0.15)',
        color: '#94a3b8',
        border: '1px solid rgba(148, 163, 184, 0.3)',
        textTransform: 'capitalize',
        whiteSpace: 'nowrap'
      }}>
        {formatted}
      </span>
    );
  }

  return (
    <div className="admin-page-container">
      {/* ── KPI Stat Cards ── */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Total Recorded Events</label>
              <div className="stat-value">{summary.totalLogs.toLocaleString()}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}>
              <Terminal size={22} />
            </div>
          </div>
          <div className="stat-card-sub">All-time tamper-proof transactions</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Today's Activity</label>
              <div className="stat-value" style={{ color: '#22c55e' }}>{summary.todayLogs}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
              <Clock size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Actions executed since midnight</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Current Filter Matches</label>
              <div className="stat-value" style={{ color: '#a855f7' }}>{totalLogsCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#a855f7' }}>
              <Filter size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Matching search criteria</div>
        </div>
      </div>

      {/* ── Table Card ── */}
      <div className="admin-table-card">
        {/* Controls Bar */}
        <div className="admin-table-controls">
          {/* Action Entity Tabs */}
          <div className="table-tabs">
            {[
              { id: 'all', label: 'All Logs' },
              { id: 'auth', label: 'Auth & Users' },
              { id: 'consultation', label: 'Consultations / Clinical' },
              { id: 'admission', label: 'Admissions' },
              { id: 'prescription', label: 'Prescriptions' },
              { id: 'medication', label: 'Pharmacy' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                className={`table-tab-btn ${actionCategory === tab.id ? 'active' : ''}`}
                onClick={() => {
                  setActionCategory(tab.id);
                  setCurrentPage(1);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', flex: '1 1 300px' }}>
            {/* Date Range Filters */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="date"
                title="Start Date"
                value={startDate}
                onChange={e => { setStartDate(e.target.value); setCurrentPage(1); }}
                style={{
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--input-border, #cbd5e1)',
                  background: 'var(--input-bg, #ffffff)',
                  color: 'var(--input-text, #0f172a)',
                  fontSize: '0.82rem'
                }}
              />
              <span style={{ color: 'var(--text-muted, #475569)', fontSize: '0.8rem' }}>to</span>
              <input
                type="date"
                title="End Date"
                value={endDate}
                onChange={e => { setEndDate(e.target.value); setCurrentPage(1); }}
                style={{
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--input-border, #cbd5e1)',
                  background: 'var(--input-bg, #ffffff)',
                  color: 'var(--input-text, #0f172a)',
                  fontSize: '0.82rem'
                }}
              />
            </div>

            {/* Search Input */}
            <div className="admin-search-box" style={{ minWidth: 200, maxWidth: 260, margin: 0 }}>
              <Search size={16} />
              <input
                type="text"
                placeholder="Search staff, action..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="admin-table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Staff / Initiator</th>
                <th>Action Performed</th>
                <th>Target Entity</th>
                <th style={{ textAlign: 'right' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '40px' }}>Loading audit logs...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                    No audit records found matching your filter parameters.
                  </td>
                </tr>
              ) : (
                logs.map(log => {
                  const userInitials = log.user
                    ? `${log.user.first_name?.[0] || ''}${log.user.last_name?.[0] || ''}`.toUpperCase()
                    : 'SYS';
                  return (
                    <tr key={log.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.84rem' }}>
                        <span style={{ color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Clock size={14} style={{ color: '#38bdf8' }} />
                          {formatTimestamp(log.created_at)}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            background: log.user ? 'rgba(56, 189, 248, 0.2)' : 'rgba(148, 163, 184, 0.2)',
                            color: log.user ? '#38bdf8' : '#94a3b8',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '0.75rem'
                          }}>
                            {userInitials}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                              {log.user ? `${log.user.first_name} ${log.user.last_name}` : 'System Automated'}
                            </div>
                            <div style={{ color: '#94a3b8', fontSize: '0.78rem' }}>
                              {log.user ? log.user.role?.replace('_', ' ') : 'Cron / Background'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{getBadge(log.action)}</td>
                      <td>
                        <span style={{
                          fontFamily: 'monospace',
                          fontSize: '0.82rem',
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: 'var(--search-box-bg, #f1f5f9)',
                          color: 'var(--text-main, #1e293b)'
                        }}>
                          {log.entity_type} #{log.entity_id}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          className="admin-action-btn edit"
                          onClick={() => setSelectedLog(log)}
                          title="View forensic payload"
                        >
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination (7 items per page) */}
        <Pagination
          currentPage={currentPage}
          totalItems={totalLogsCount}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          itemName="logs"
        />
      </div>

      {/* ── Log Details Modal ── */}
      {selectedLog && (
        <div className="modal-overlay" onClick={() => setSelectedLog(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText size={18} style={{ color: 'var(--admin-accent, #38bdf8)' }} /> Audit Transaction #{selectedLog.id}
              </h3>
              <button className="modal-close" onClick={() => setSelectedLog(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 12,
                marginBottom: 16,
                padding: 12,
                background: 'var(--admin-bg, #f0f4f8)',
                border: '1px solid var(--admin-card-border, #e2e8f0)',
                borderRadius: 8,
                fontSize: '0.88rem'
              }}>
                <div>
                  <span style={{ color: 'var(--admin-text-muted, #64748b)', display: 'block', fontSize: '0.78rem' }}>ACTION</span>
                  <strong>{selectedLog.action}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--admin-text-muted, #64748b)', display: 'block', fontSize: '0.78rem' }}>TIMESTAMP</span>
                  <span>{formatTimestamp(selectedLog.created_at)}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--admin-text-muted, #64748b)', display: 'block', fontSize: '0.78rem' }}>INITIATOR</span>
                  <span>{selectedLog.user ? `${selectedLog.user.first_name} ${selectedLog.user.last_name} (${selectedLog.user.email})` : 'System Process'}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--admin-text-muted, #64748b)', display: 'block', fontSize: '0.78rem' }}>TARGET ENTITY</span>
                  <span style={{ fontFamily: 'monospace' }}>{selectedLog.entity_type} #{selectedLog.entity_id}</span>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <h4 style={{
                  color: 'var(--admin-text, #1e293b)',
                  fontSize: '0.9rem',
                  margin: '0 0 8px',
                  fontWeight: 700
                }}>
                  Event Details
                </h4>
                <AuditDetails details={selectedLog.details} />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="admin-btn-primary"
                onClick={() => setSelectedLog(null)}
              >
                Close Record
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
