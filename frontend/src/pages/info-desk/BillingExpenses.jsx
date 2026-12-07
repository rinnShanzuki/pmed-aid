import { useState, useEffect } from 'react';
import api from '../../services/api';
import { Search, Receipt, Printer, Eye, X, DollarSign, FileText } from 'lucide-react';
import Pagination from '../../components/common/Pagination';

export default function BillingExpenses() {
  const [bills, setBills] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [viewData, setViewData] = useState(null);
  const [genAdmissionId, setGenAdmissionId] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  async function fetchBills() {
    try {
      const { data } = await api.get('/billing');
      setBills(data.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  async function fetchAdmissions() {
    try {
      const { data } = await api.get('/admissions');
      setAdmissions(data.data);
    } catch (err) { console.error(err); }
  }

  useEffect(() => { fetchBills(); fetchAdmissions(); }, []);

  async function handleGenerate(e) {
    e.preventDefault(); setError('');
    if (!genAdmissionId) {
      setError('Please select an admission.');
      return;
    }
    try {
      const { data } = await api.post('/billing/generate', { admission_id: genAdmissionId });
      setSuccess('Bill generated successfully!');
      setModal(null); fetchBills();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to generate bill.'); }
  }

  async function openView(id) {
    try {
      const { data } = await api.get(`/billing/${id}`);
      setViewData(data.data); setModal('view');
    } catch (err) { console.error(err); }
  }

  async function updateStatus(id, status) {
    try {
      await api.patch(`/billing/${id}/status`, { status });
      setSuccess(`Bill marked as ${status}!`);
      fetchBills();
      if (viewData && viewData.id === id) {
        const { data } = await api.get(`/billing/${id}`);
        setViewData(data.data);
      }
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { console.error(err); }
  }

  function handlePrint(bill) {
    const printWin = window.open('', '_blank');
    const itemsHtml = (bill.items || []).map((it, i) => `
      <tr><td>${i + 1}</td><td>${it.description}</td><td>${it.item_type?.replace('_', ' ')}</td>
      <td>${it.quantity}</td><td>₱${Number(it.unit_price).toFixed(2)}</td><td>₱${Number(it.total_price).toFixed(2)}</td></tr>
    `).join('');
    printWin.document.write(`<html><head><title>Bill #${bill.id}</title>
      <style>body{font-family:Arial;padding:40px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f5f5f5}.total{font-size:1.2em;font-weight:bold;text-align:right;margin-top:20px}</style></head>
      <body><h2>PMed-Aid Billing Summary</h2>
      <p><strong>Patient:</strong> ${bill.patient?.first_name} ${bill.patient?.last_name}</p>
      <p><strong>Status:</strong> ${bill.status}</p>
      <p><strong>Date:</strong> ${new Date(bill.created_at || bill.createdAt).toLocaleDateString()}</p>
      <table><thead><tr><th>#</th><th>Description</th><th>Type</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr></thead><tbody>${itemsHtml}</tbody></table>
      <p class="total">Total Amount: ₱${Number(bill.total_amount).toFixed(2)}</p>
      </body></html>`);
    printWin.document.close();
    printWin.print();
  }

  const filtered = bills.filter(b => {
    if (!search) return true;
    const name = `${b.patient?.first_name} ${b.patient?.last_name}`.toLowerCase();
    return name.includes(search.toLowerCase());
  });

  const totalItems = filtered.length;
  const paginatedItems = filtered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <>
      {success && <div style={{ padding: '12px 16px', background: '#dcfce7', color: '#166534', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>{success}</div>}

      <div className="id-card">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input placeholder="Search patient..." value={search} onChange={e => setSearch(e.target.value)}
              style={{ padding: '10px 14px 10px 38px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.92rem', width: '100%', minHeight: 42, boxSizing: 'border-box' }} />
          </div>
          <button className="action-btn primary" onClick={() => { setGenAdmissionId(''); setError(''); setModal('generate'); }} style={{ minHeight: 42 }}>
            <DollarSign size={16} /> Generate Bill
          </button>
        </div>

        <div className="id-table-container">
          <table className="id-table">
            <thead><tr><th>Patient</th><th>Admission</th><th>Total</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32 }}>Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No bills found. Generate one for an admission.</td></tr>
              ) : paginatedItems.map(b => (
                <tr key={b.id}>
                  <td><strong>{b.patient?.first_name} {b.patient?.last_name}</strong></td>
                  <td>#{b.admission_id}</td>
                  <td style={{ fontWeight: 700 }}>₱{Number(b.total_amount).toFixed(2)}</td>
                  <td><span className={`badge ${b.status === 'paid' ? 'active' : b.status === 'unpaid' ? 'pending' : 'inactive'}`}>{b.status}</span></td>
                  <td style={{ fontSize: '0.85rem', color: '#64748b' }}>{new Date(b.created_at || b.createdAt).toLocaleDateString()}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="action-btn outline" onClick={() => openView(b.id)}><Eye size={14} /></button>
                      <button className="action-btn outline" onClick={() => handlePrint(b)}><Printer size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination
            currentPage={currentPage}
            totalItems={totalItems}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="bills"
          />
        </div>
      </div>

      {/* Generate Bill Modal */}
      {modal === 'generate' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Generate Bill for Admission</h3>
                <p className="modal-subtitle">Calculates room charges and medication costs automatically.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal"><X size={20} /></button>
            </div>
            <form className="modal-form" onSubmit={handleGenerate}>
              <div className="modal-body">
                {error && <div className="modal-alert-error">{error}</div>}
                <div className="modal-form-group">
                  <label>Select Admission *</label>
                  <select value={genAdmissionId} onChange={e => setGenAdmissionId(e.target.value)} required>
                    <option value="">Select an admission</option>
                    {admissions.map(a => (
                      <option key={a.id} value={a.id}>
                        #{a.id} — {a.patient?.first_name} {a.patient?.last_name} ({a.status}) — {new Date(a.admission_date).toLocaleDateString()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn-primary">Generate Bill</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Bill Modal */}
      {modal === 'view' && viewData && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal pmed-form-modal" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Bill #{viewData.id} Details</h3>
                <p className="modal-subtitle">{viewData.patient?.first_name} {viewData.patient?.last_name}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button type="button" className="admin-btn-secondary" onClick={() => handlePrint(viewData)}><Printer size={14} /> Print</button>
                <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close modal"><X size={20} /></button>
              </div>
            </div>
            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <p style={{ margin: 0 }}><strong>Patient:</strong> {viewData.patient?.first_name} {viewData.patient?.last_name}</p>
                <p style={{ margin: 0 }}><strong>Status:</strong> <span className={`badge ${viewData.status === 'paid' ? 'active' : 'pending'}`}>{viewData.status}</span></p>
              </div>

              <div className="modal-section-title">Charges</div>
              {viewData.items?.length > 0 ? viewData.items.map((it, i) => (
                <div key={i} className="modal-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px' }}>
                  <div>
                    <strong>{it.description}</strong>
                    <p style={{ margin: '2px 0 0', fontSize: '0.8rem', opacity: 0.72 }}>{it.item_type?.replace('_', ' ')} — Qty: {it.quantity} × ₱{Number(it.unit_price).toFixed(2)}</p>
                  </div>
                  <span style={{ fontWeight: 700 }}>₱{Number(it.total_price).toFixed(2)}</span>
                </div>
              )) : <p style={{ opacity: 0.72, margin: 0 }}>No line items. Room and medication prices may need to be configured.</p>}

              <div className="modal-patient-banner" style={{ justifyContent: 'space-between' }}>
                <span style={{ fontSize: '1rem', fontWeight: 600 }}>Total Amount</span>
                <span style={{ fontSize: '1.4rem', fontWeight: 800 }}>₱{Number(viewData.total_amount).toFixed(2)}</span>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>Close</button>
              {viewData.status !== 'paid' && (
                <>
                  <button type="button" className="admin-btn-secondary" onClick={() => updateStatus(viewData.id, 'partial')}>Partial Payment</button>
                  <button type="button" className="admin-btn-primary" onClick={() => updateStatus(viewData.id, 'paid')}>Mark as Paid</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const lbl = { display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--label-color, #475569)', marginBottom: 6 };
const inp = { width: '100%', padding: '10px 14px', border: '1px solid var(--input-border, #e2e8f0)', borderRadius: 8, fontSize: '0.9rem', boxSizing: 'border-box', background: 'var(--input-bg, #fff)', color: 'var(--text-main, #0f172a)' };
const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const modalBox = { background: 'var(--modal-bg, #fff)', color: 'var(--text-main, #0f172a)', borderRadius: 16, width: '100%', maxWidth: 540, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--modal-border, rgba(226, 232, 240, 0.8))', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)' };
