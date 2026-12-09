import { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  QrCode, Search, Eye, Unlink, Ban, CheckCircle2,
  AlertTriangle, X, Copy, Check, Printer, ShieldCheck
} from 'lucide-react';
import Pagination from '../../components/common/Pagination';

export default function QrManagement() {
  const [qrCodes, setQrCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;

  // Modals & Action States
  const [modal, setModal] = useState(null); // 'view' | 'unbind' | 'revoke'
  const [selectedQr, setSelectedQr] = useState(null);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function fetchQrData() {
    try {
      setLoading(true);
      const { data } = await api.get('/info-desk/qr-codes');
      setQrCodes(data.data || []);
    } catch (err) {
      console.error('Failed to load QR codes:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchQrData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, typeFilter]);

  function formatDate(dStr) {
    if (!dStr) return '—';
    const d = new Date(dStr);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }

  async function handleUnbind() {
    setError('');
    setSubmitting(true);
    try {
      await api.put(`/qr-codes/${selectedQr.id}/unbind`);
      setSuccess(`QR code successfully unbound from user account.`);
      setModal(null);
      fetchQrData();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to unbind QR code.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke() {
    setError('');
    setSubmitting(true);
    try {
      await api.put(`/qr-codes/${selectedQr.id}/revoke`);
      setSuccess(`QR code permanently revoked/deactivated.`);
      setModal(null);
      fetchQrData();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to revoke QR code.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopy(text) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handlePrintQr(qr) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>PMed-Aid QR Code Pass - ${qr.patient?.first_name} ${qr.patient?.last_name}</title>
          <style>
            body { font-family: sans-serif; text-align: center; padding: 40px; }
            .card { border: 2px dashed #0284c7; border-radius: 16px; padding: 30px; display: inline-block; max-width: 380px; }
            h2 { color: #0f172a; margin-bottom: 4px; }
            p { color: #64748b; margin: 4px 0 16px; font-size: 14px; }
            img { width: 220px; height: 220px; }
            .code { font-family: monospace; font-size: 11px; color: #475569; word-break: break-all; margin-top: 10px; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2>PMed-Aid Adherence Pass</h2>
            <p>Patient: <strong>${qr.patient?.first_name} ${qr.patient?.last_name}</strong></p>
            <img src="${qr.qr_image}" alt="QR Code" />
            <div class="code">${qr.code}</div>
            <p style="font-size: 11px; margin-top: 15px;">Renato Umali Reyes Hospital of Bongabong</p>
          </div>
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  }

  // Filter & Pagination
  const filtered = qrCodes.filter(qr => {
    const pName = `${qr.patient?.first_name || ''} ${qr.patient?.last_name || ''}`.toLowerCase();
    const boundEmail = (qr.boundUser?.email || '').toLowerCase();
    const codeStr = (qr.code || '').toLowerCase();
    const matchesSearch = !search
      || pName.includes(search.toLowerCase())
      || boundEmail.includes(search.toLowerCase())
      || codeStr.includes(search.toLowerCase());

    const isBound = qr.status === 'bound' || !!qr.bound_user_id;
    const isInactive = qr.status === 'inactive';
    const isActive = !isBound && !isInactive;

    const matchesStatus = statusFilter === 'all'
      || (statusFilter === 'active' && isActive)
      || (statusFilter === 'bound' && isBound)
      || (statusFilter === 'inactive' && isInactive);

    const matchesType = typeFilter === 'all' || qr.type === typeFilter;

    return matchesSearch && matchesStatus && matchesType;
  });

  const totalItems = filtered.length;
  const paginatedItems = filtered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Summary KPIs
  const totalCount = qrCodes.length;
  const boundCount = qrCodes.filter(q => q.status === 'bound' || !!q.bound_user_id).length;
  const activeUnboundCount = qrCodes.filter(q => q.status === 'active' && !q.bound_user_id).length;
  const inactiveCount = qrCodes.filter(q => q.status === 'inactive').length;

  return (
    <div className="admin-page-container">
      {/* ── Notifications ── */}
      {success && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
          background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.3)',
          color: '#22c55e', borderRadius: 10, marginBottom: 20, fontWeight: 500
        }}>
          <CheckCircle2 size={18} /> {success}
        </div>
      )}

      {/* ── KPI Stat Cards ── */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Total QR Passes</label>
              <div className="stat-value">{totalCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}>
              <QrCode size={22} />
            </div>
          </div>
          <div className="stat-card-sub">All-time passes issued</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Bound Passes</label>
              <div className="stat-value" style={{ color: '#22c55e' }}>{boundCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
              <ShieldCheck size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Linked to admission/Rx or portal</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Unbound / Available</label>
              <div className="stat-value" style={{ color: '#38bdf8' }}>{activeUnboundCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(14, 165, 233, 0.15)', color: '#38bdf8' }}>
              <CheckCircle2 size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Ready for first-time scan</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Revoked / Inactive</label>
              <div className="stat-value" style={{ color: '#ef4444' }}>{inactiveCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
              <Ban size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Disabled or expired tokens</div>
        </div>
      </div>

      {/* ── Table Card ── */}
      <div className="admin-table-card">
        {/* Controls Bar */}
        <div className="admin-table-controls">
          {/* Status Tabs */}
          <div className="table-tabs">
            {[
              { id: 'all', label: 'All Passes' },
              { id: 'bound', label: 'Bound Only' },
              { id: 'active', label: 'Unbound Active' },
              { id: 'inactive', label: 'Revoked / Expired' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                className={`table-tab-btn ${statusFilter === tab.id ? 'active' : ''}`}
                onClick={() => { setStatusFilter(tab.id); setCurrentPage(1); }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Type Filter */}
            <select
              value={typeFilter}
              onChange={e => { setTypeFilter(e.target.value); setCurrentPage(1); }}
              className="table-select"
            >
              <option value="all">All Types</option>
              <option value="in_hospital">In-Hospital</option>
              <option value="discharge">Discharge</option>
            </select>

            {/* Search Box */}
            <div className="admin-search-box" style={{ minWidth: 180, maxWidth: 260, margin: 0 }}>
              <Search size={16} />
              <input
                type="text"
                placeholder="Search patient, code, email..."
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
                <th>Patient</th>
                <th>QR Pass ID / Code</th>
                <th>Pass Type</th>
                <th>Account Binding Status</th>
                <th>Issued / Scanned</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '40px' }}>Loading QR codes...</td>
                </tr>
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                    No QR passes found matching your filter criteria.
                  </td>
                </tr>
              ) : (
                paginatedItems.map(qr => {
                  const isBound = qr.status === 'bound' || !!qr.bound_user_id;
                  const isInactive = qr.status === 'inactive';
                  return (
                    <tr key={qr.id}>
                      <td>
                        <strong style={{ fontSize: '0.94rem' }}>
                          {qr.patient?.first_name} {qr.patient?.last_name}
                        </strong>
                        <div style={{ color: '#94a3b8', fontSize: '0.78rem' }}>
                          Patient ID: #{qr.patient_id}
                        </div>
                      </td>
                      <td>
                        <span style={{
                          fontFamily: 'monospace',
                          fontSize: '0.82rem',
                          padding: '3px 8px',
                          borderRadius: 6,
                          background: 'rgba(255,255,255,0.06)',
                          color: '#38bdf8'
                        }}>
                          {qr.code?.substring(0, 16)}...
                        </span>
                      </td>
                      <td>
                        <span style={{
                          padding: '3px 9px',
                          borderRadius: 6,
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          textTransform: 'capitalize',
                          background: qr.type === 'in_hospital' ? 'rgba(99, 102, 241, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: qr.type === 'in_hospital' ? '#818cf8' : '#10b981',
                          border: `1px solid rgba(255,255,255,0.1)`
                        }}>
                          {qr.type?.replace('_', ' ')}
                        </span>
                      </td>
                      <td>
                        {isInactive ? (
                          <span style={{
                            padding: '4px 10px', borderRadius: 12, fontSize: '0.78rem',
                            fontWeight: 600, background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444',
                            border: '1px solid rgba(239, 68, 68, 0.3)'
                          }}>
                            Revoked / Inactive
                          </span>
                        ) : isBound ? (
                          <div>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 5,
                              padding: '3px 8px', borderRadius: 12, fontSize: '0.76rem',
                              fontWeight: 600, background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e',
                              border: '1px solid rgba(34, 197, 94, 0.3)'
                            }}>
                              <ShieldCheck size={13} /> {qr.boundUser || qr.bound_user_id ? 'Bound to Account' : 'Bound (Admitted & Rx)'}
                            </span>
                            <div style={{ color: '#94a3b8', fontSize: '0.78rem', marginTop: 2 }}>
                              {qr.boundUser?.email || (qr.admission_id ? `Admission #${qr.admission_id}${qr.prescription_id ? ` • Rx #${qr.prescription_id}` : ''}` : 'Active Inpatient Pass')}
                            </div>
                          </div>
                        ) : (
                          <span style={{
                            padding: '4px 10px', borderRadius: 12, fontSize: '0.78rem',
                            fontWeight: 600, background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8',
                            border: '1px solid rgba(56, 189, 248, 0.3)'
                          }}>
                            Active (Unbound)
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                          <div>Issued: {formatDate(qr.created_at)}</div>
                          {qr.last_scan_date && (
                            <div style={{ color: '#38bdf8', fontSize: '0.75rem' }}>
                              Scanned: {formatDate(qr.last_scan_date)}
                            </div>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 8 }}>
                          <button
                            className="admin-action-btn edit"
                            onClick={() => {
                              setSelectedQr(qr);
                              setModal('view');
                            }}
                            title="Inspect & Print QR Code"
                          >
                            <Eye size={15} />
                          </button>
                          {isBound && (
                            <button
                              className="admin-action-btn edit"
                              style={{ color: '#f59e0b', borderColor: 'rgba(245, 158, 11, 0.3)' }}
                              onClick={() => {
                                setSelectedQr(qr);
                                setError('');
                                setModal('unbind');
                              }}
                              title="Unbind Account"
                            >
                              <Unlink size={15} />
                            </button>
                          )}
                          {!isInactive && (
                            <button
                              className="admin-action-btn delete"
                              onClick={() => {
                                setSelectedQr(qr);
                                setError('');
                                setModal('revoke');
                              }}
                              title="Revoke / Deactivate QR"
                            >
                              <Ban size={15} />
                            </button>
                          )}
                        </div>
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
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          itemName="QR passes"
        />
      </div>

      {/* ── View / Print Modal ── */}
      {modal === 'view' && selectedQr && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440, textAlign: 'center' }}>
            <div className="modal-header">
              <h3 style={{ margin: '0 auto', display: 'flex', alignItems: 'center', gap: 8 }}>
                <QrCode size={20} style={{ color: '#38bdf8' }} /> Adherence Pass
              </h3>
              <button className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: '24px 20px' }}>
              <div style={{
                background: '#fff',
                padding: 16,
                borderRadius: 16,
                display: 'inline-block',
                boxShadow: '0 4px 24px rgba(0,0,0,0.2)',
                marginBottom: 16
              }}>
                <img
                  src={selectedQr.qr_image}
                  alt="QR Code"
                  style={{ width: 200, height: 200, display: 'block' }}
                />
              </div>

              <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-main, #0f172a)' }}>
                {selectedQr.patient?.first_name} {selectedQr.patient?.last_name}
              </div>
              <div style={{ color: '#94a3b8', fontSize: '0.85rem', marginBottom: 16, textTransform: 'capitalize' }}>
                Pass Type: {selectedQr.type?.replace('_', ' ')} • Status: {selectedQr.status}
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--search-box-bg, #f1f5f9)',
                padding: '8px 12px',
                borderRadius: 8,
                border: '1px solid var(--divider-color, #e2e8f0)',
                marginBottom: 20
              }}>
                <span style={{
                  fontFamily: 'monospace',
                  fontSize: '0.78rem',
                  color: '#38bdf8',
                  wordBreak: 'break-all',
                  flex: 1,
                  textAlign: 'left'
                }}>
                  {selectedQr.code}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(selectedQr.code)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: copied ? '#22c55e' : '#94a3b8',
                    cursor: 'pointer',
                    padding: 4
                  }}
                  title="Copy Code"
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  style={{ flex: 1 }}
                  onClick={() => handlePrintQr(selectedQr)}
                >
                  <Printer size={16} /> Print Physical Pass
                </button>
                <button
                  type="button"
                  className="admin-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => setModal(null)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Unbind Modal ── */}
      {modal === 'unbind' && selectedQr && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f59e0b' }}>
                <Unlink size={18} /> Unbind QR Code
              </h3>
              <button className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              {error && (
                <div style={{
                  padding: '10px 14px', background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444',
                  borderRadius: 8, marginBottom: 14, fontSize: '0.88rem'
                }}>
                  {error}
                </div>
              )}
              <p style={{ color: '#94a3b8', lineHeight: 1.6 }}>
                Are you sure you want to unbind this QR code from account <strong>{selectedQr.boundUser?.email || 'current user'}</strong>?
              </p>
              <p style={{ color: '#94a3b8', fontSize: '0.84rem', marginTop: 8 }}>
                Once unbound, the QR code status will return to <strong>Active</strong> and can be rescanned or rebound to the correct patient portal account.
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setModal(null)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-primary"
                style={{ background: '#f59e0b', borderColor: '#f59e0b' }}
                onClick={handleUnbind}
                disabled={submitting}
              >
                {submitting ? 'Unbinding...' : 'Confirm Unbind'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Revoke Modal ── */}
      {modal === 'revoke' && selectedQr && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#ef4444' }}>
                <Ban size={18} /> Revoke QR Pass
              </h3>
              <button className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              {error && (
                <div style={{
                  padding: '10px 14px', background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444',
                  borderRadius: 8, marginBottom: 14, fontSize: '0.88rem'
                }}>
                  {error}
                </div>
              )}
              <p style={{ color: '#94a3b8', lineHeight: 1.6 }}>
                Are you sure you want to revoke this pass for <strong>{selectedQr.patient?.first_name} {selectedQr.patient?.last_name}</strong>?
              </p>
              <p style={{ color: '#ef4444', fontSize: '0.84rem', marginTop: 8 }}>
                Warning: Anyone scanning this QR code in the future will be informed that the code is inactive and no longer valid.
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setModal(null)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-primary"
                style={{ background: '#ef4444', borderColor: '#ef4444' }}
                onClick={handleRevoke}
                disabled={submitting}
              >
                {submitting ? 'Revoking...' : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
