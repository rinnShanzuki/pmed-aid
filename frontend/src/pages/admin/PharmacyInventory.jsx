import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { useRealtimeSync } from '../../contexts/RealtimeSyncContext';
import { useAuth } from '../../hooks/useAuth';
import {
  Pill, Search, Plus, Pencil, PackagePlus, AlertTriangle,
  CheckCircle2, X, AlertCircle, Sparkles, ShoppingCart, RefreshCw,
  Archive, Minus
} from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import { validateIntRange } from '../../utils/validation';

const INITIAL_FORM = {
  name: '',
  generic_name: '',
  category: 'Antibiotics',
  stock: 50,
  unit_price: 0,
  status: 'active',
  description: ''
};

const CATEGORIES = [
  'Antibiotics',
  'Analgesics / Antipyretics',
  'Antihypertensives',
  'Cardiovascular',
  'Antidiabetics',
  'Antihistamines',
  'Gastrointestinal',
  'Respiratory',
  'I.V. Fluids & Electrolytes',
  'Vaccines & Biologicals',
  'Vitamins & Supplements',
  'Other'
];

export default function PharmacyInventory() {
  const { user } = useAuth();
  const canManagePharmacy = user?.role === 'pharmacy';
  const { on, off } = useRealtimeSync();
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'pickups'
  const [medications, setMedications] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Inventory Filtering & Pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;

  // Pickups Filtering
  const [pickupSearch, setPickupSearch] = useState('');

  // Modals & Action States
  const [modal, setModal] = useState(null); // 'add' | 'edit' | 'restock'
  const [selectedMed, setSelectedMed] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [restockQty, setRestockQty] = useState(10);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Dispense Modal State
  const [dispenseModal, setDispenseModal] = useState(null); // { itemId, medicationName, dosage, patientName, matchedMed }
  const [dispenseForm, setDispenseForm] = useState({ medication_id: '', quantity: 1 });

  const fetchInventory = useCallback(async () => {
    try {
      const { data } = await api.get('/pharmacy/inventory');
      if (data.success) {
        setMedications(data.data.medications || []);
      }
    } catch (err) {
      console.error('Failed to load pharmacy inventory:', err);
    }
  }, []);

  const fetchPickups = useCallback(async () => {
    try {
      const { data } = await api.get('/pharmacy/pending-pickups');
      if (data.success) {
        setPickups(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load pending pickups:', err);
    }
  }, []);

  const fetchAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    await Promise.all([fetchInventory(), fetchPickups()]);
    setLoading(false);
    if (isRefresh) setRefreshing(false);
  }, [fetchInventory, fetchPickups]);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(() => fetchAll(), 60000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  // Real-time synchronization with system events
  useEffect(() => {
    const handleSync = () => {
      fetchAll(true);
    };

    on('prescription:created', handleSync);
    on('prescription:updated', handleSync);
    on('pharmacy:dispensed', handleSync);
    on('pharmacy:restocked', handleSync);
    on('pharmacy:inventory_changed', handleSync);
    on('consultation:completed', handleSync);
    on('admission:created', handleSync);

    return () => {
      off('prescription:created', handleSync);
      off('prescription:updated', handleSync);
      off('pharmacy:dispensed', handleSync);
      off('pharmacy:restocked', handleSync);
      off('pharmacy:inventory_changed', handleSync);
      off('consultation:completed', handleSync);
      off('admission:created', handleSync);
    };
  }, [on, off, fetchAll]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, categoryFilter]);

  function openAddModal() {
    setForm(INITIAL_FORM);
    setError('');
    setModal('add');
  }

  function openEditModal(med) {
    setSelectedMed(med);
    setForm({
      name: med.name,
      generic_name: med.generic_name || '',
      category: med.category || 'Other',
      stock: med.stock,
      unit_price: 0,
      status: med.status,
      description: med.description || ''
    });
    setError('');
    setModal('edit');
  }

  function openRestockModal(med) {
    setSelectedMed(med);
    setRestockQty(10);
    setError('');
    setModal('restock');
  }

  function openDispenseModal(rx, item) {
    const cleanName = (item.medication_name || '').toLowerCase().trim();
    const cleanDosage = (item.dosage || '').toLowerCase().trim();

    // 1. Try matching both name and dosage
    let matched = null;
    if (cleanDosage) {
      const dosageNum = cleanDosage.replace(/\s+/g, '');
      matched = medications.find(m => {
        const mName = m.name.toLowerCase();
        return mName.includes(cleanName) && mName.includes(dosageNum);
      });
    }

    // 2. Exact match
    if (!matched) {
      matched = medications.find(m => m.name.toLowerCase() === cleanName);
    }

    // 3. Substring match
    if (!matched) {
      matched = medications.find(m => cleanName.includes(m.name.toLowerCase()) || m.name.toLowerCase().includes(cleanName));
    }

    // 4. Generic match
    if (!matched) {
      matched = medications.find(m => m.generic_name && (cleanName.includes(m.generic_name.toLowerCase()) || m.generic_name.toLowerCase().includes(cleanName)));
    }

    let suggestedQty = 1;
    let num = parseInt(item.duration, 10) || 1;
    let durStr = (item.duration || '').toLowerCase();
    let days = num;
    if (durStr.includes('month')) days = num * 30;
    else if (durStr.includes('week')) days = num * 7;
    else if (durStr.includes('day')) days = num;
    const freq = parseInt(item.frequency, 10) || 1;
    if (item.frequency_unit === 'daily') suggestedQty = freq * days;
    else if (item.frequency_unit === 'hourly') suggestedQty = Math.max(1, Math.round((24 / (item.interval_hours || 8)) * days));
    if (suggestedQty <= 0 || suggestedQty > 100) suggestedQty = 1;

    setDispenseModal({
      itemId: item.id,
      medicationName: item.medication_name,
      dosage: item.dosage,
      patientName: `${rx.patient?.first_name} ${rx.patient?.last_name}`,
      matchedMed: matched || null,
    });
    setDispenseForm({
      medication_id: matched ? matched.id.toString() : '',
      quantity: suggestedQty,
    });
    setError('');
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError('');
    const medName = String(form.name || '').trim();
    if (medName.length < 2) {
      setError('Medication name must be at least 2 characters.');
      return;
    }
    const stockErr = validateIntRange(form.stock, 'Stock quantity', { min: 0, max: 100000, required: modal === 'add' });
    if (stockErr) {
      setError(stockErr);
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        name: medName,
        generic_name: String(form.generic_name || '').trim(),
        description: String(form.description || '').trim(),
        stock: parseInt(form.stock, 10) || 0,
        unit_price: 0
      };

      if (modal === 'add') {
        await api.post('/medications', payload);
        setSuccess('Medication successfully cataloged into inventory.');
      } else if (modal === 'edit') {
        await api.put(`/medications/${selectedMed.id}`, payload);
        setSuccess('Medication updated successfully.');
      }
      setModal(null);
      fetchInventory();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Operation failed. Please verify input.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRestockSubmit(e) {
    e.preventDefault();
    setError('');
    const qtyErr = validateIntRange(restockQty, 'Quantity to add', { min: 1, max: 50000, required: true });
    if (qtyErr) {
      setError(qtyErr);
      return;
    }
    setSubmitting(true);
    try {
      const qty = parseInt(restockQty, 10);
      await api.post(`/pharmacy/restock/${selectedMed.id}`, { quantity: qty });
      setSuccess(`Successfully added +${qty} units to ${selectedMed.name}.`);
      setModal(null);
      fetchInventory();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to restock medication.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDispenseSubmit(e) {
    e.preventDefault();
    if (!dispenseModal) return;
    setError('');
    if (!dispenseForm.medication_id) {
      setError('Please select an inventory item.');
      return;
    }
    const selectedStockMed = medications.find(m => String(m.id) === String(dispenseForm.medication_id));
    const maxStock = selectedStockMed ? Number(selectedStockMed.stock) : 10000;
    const qtyErr = validateIntRange(dispenseForm.quantity, 'Quantity to dispense', { min: 1, max: Math.max(1, maxStock), required: true });
    if (qtyErr) {
      setError(selectedStockMed && Number(dispenseForm.quantity) > maxStock
        ? `Cannot dispense ${dispenseForm.quantity} units — only ${maxStock} available in stock.`
        : qtyErr);
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/pharmacy/dispense', {
        prescription_item_id: dispenseModal.itemId,
        medication_id: parseInt(dispenseForm.medication_id, 10),
        quantity: parseInt(dispenseForm.quantity, 10),
      });
      setSuccess(`Medication successfully dispensed to ${dispenseModal.patientName}.`);
      setDispenseModal(null);
      setDispenseForm({ medication_id: '', quantity: 1 });
      fetchAll(true);
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to dispense medication.');
    } finally {
      setSubmitting(false);
    }
  }

  // Filtering Inventory
  const filtered = medications.filter(med => {
    const nameMatch = (med.name || '').toLowerCase().includes(search.toLowerCase());
    const genericMatch = (med.generic_name || '').toLowerCase().includes(search.toLowerCase());
    const categoryMatch = (med.category || '').toLowerCase().includes(search.toLowerCase());
    const matchesSearch = !search || nameMatch || genericMatch || categoryMatch;

    const matchesCategory = categoryFilter === 'all' || med.category === categoryFilter;

    let matchesStatus = true;
    if (statusFilter === 'in_stock') matchesStatus = med.stock > 10 && med.status === 'active';
    else if (statusFilter === 'low_stock') matchesStatus = med.stock > 0 && med.stock <= 10;
    else if (statusFilter === 'out_of_stock') matchesStatus = med.stock === 0 || med.status === 'out_of_stock';
    else if (statusFilter === 'inactive') matchesStatus = med.status === 'inactive';

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const totalItems = filtered.length;
  const paginatedItems = filtered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Filtering Pickups
  const filteredPickups = pickups.filter(p => {
    if (!pickupSearch) return true;
    const q = pickupSearch.toLowerCase();
    const patientName = `${p.patient?.first_name} ${p.patient?.last_name}`.toLowerCase();
    const doctorName = `${p.doctor?.first_name} ${p.doctor?.last_name}`.toLowerCase();
    const itemNames = (p.items || []).map(i => (i.medication_name || '').toLowerCase()).join(' ');
    return patientName.includes(q) || doctorName.includes(q) || itemNames.includes(q);
  });

  // Summary Metrics
  const totalItemsCount = medications.length;
  const totalStockSum = medications.reduce((sum, m) => sum + (m.stock || 0), 0);
  const lowStockCount = medications.filter(m => m.stock > 0 && m.stock <= 10).length;
  const outOfStockCount = medications.filter(m => m.stock === 0 || m.status === 'out_of_stock').length;

  return (
    <div className="admin-page-container">
      {/* ── Page Header ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--admin-text)', margin: 0 }}>
            Pharmacy Inventory
          </h2>
          <p style={{ margin: '4px 0 0', color: 'var(--admin-text-muted)', fontSize: '0.85rem' }}>
            {canManagePharmacy
              ? 'Monitor stock levels, catalog medications, and dispense prescriptions.'
              : 'View pharmacy stock levels and monitor pending prescription pickups.'}
          </p>
        </div>
        <button
          type="button"
          className="topbar-icon-btn"
          onClick={() => fetchAll(true)}
          disabled={refreshing}
          title="Refresh Inventory"
          style={{ width: 'auto', padding: '0 14px', gap: 6, display: 'flex', alignItems: 'center', height: '36px', borderRadius: '8px' }}
        >
          <RefreshCw size={15} style={refreshing ? { animation: 'spin 1s linear infinite' } : {}} />
          <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>Refresh</span>
        </button>
      </div>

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
              <label>Formulary Drug Items</label>
              <div className="stat-value">{totalItemsCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}>
              <Pill size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Active pharmaceutical catalog</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Total Units in Stock</label>
              <div className="stat-value" style={{ color: '#22c55e' }}>{totalStockSum.toLocaleString()}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
              <CheckCircle2 size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Aggregated doses available</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Low Stock Warning</label>
              <div className="stat-value" style={{ color: lowStockCount > 0 ? '#f59e0b' : 'var(--admin-text-muted)' }}>
                {lowStockCount}
              </div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
              <AlertTriangle size={22} />
            </div>
          </div>
          <div className="stat-card-sub">10 units or fewer remaining</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Out of Stock</label>
              <div className="stat-value" style={{ color: outOfStockCount > 0 ? '#ef4444' : '#22c55e' }}>
                {outOfStockCount}
              </div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
              <AlertCircle size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Critically depleted inventory</div>
        </div>
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="table-tabs" style={{ marginBottom: 20, borderBottom: '1px solid var(--admin-card-border)', paddingBottom: 10 }}>
        <button
          type="button"
          className={`table-tab-btn ${activeTab === 'inventory' ? 'active' : ''}`}
          onClick={() => setActiveTab('inventory')}
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 18px', fontSize: '0.88rem' }}
        >
          <Archive size={16} />
          <span>Inventory Management</span>
        </button>
        <button
          type="button"
          className={`table-tab-btn ${activeTab === 'pickups' ? 'active' : ''}`}
          onClick={() => setActiveTab('pickups')}
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 18px', fontSize: '0.88rem' }}
        >
          <ShoppingCart size={16} />
          <span>Pending Pickups</span>
          {pickups.length > 0 && (
            <span style={{
              background: 'var(--admin-accent, #38bdf8)',
              color: '#fff',
              borderRadius: 9999,
              padding: '2px 8px',
              fontSize: '0.72rem',
              fontWeight: 700
            }}>
              {pickups.length}
            </span>
          )}
        </button>
      </div>

      {/* ── TAB 1: Inventory Management ── */}
      {activeTab === 'inventory' && (
        <div className="admin-table-card">
          {/* Controls Bar */}
          <div className="admin-table-controls">
            {/* Status Filter Tabs */}
            <div className="table-tabs">
              {[
                { id: 'all', label: 'All Medications' },
                { id: 'in_stock', label: 'In Stock' },
                { id: 'low_stock', label: 'Low Stock' },
                { id: 'out_of_stock', label: 'Out of Stock' }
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
              {/* Category Filter */}
              <select
                value={categoryFilter}
                onChange={e => { setCategoryFilter(e.target.value); setCurrentPage(1); }}
                className="table-select"
              >
                <option value="all">All Therapeutic Categories</option>
                {CATEGORIES.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              {/* Search Box */}
              <div className="admin-search-box" style={{ minWidth: 180, maxWidth: 260, margin: 0 }}>
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Search drug, generic, class..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>

              {canManagePharmacy && (
                <button type="button" className="btn-add" onClick={openAddModal}>
                  <Plus size={16} /> Add Medication
                </button>
              )}
            </div>
          </div>

          {/* Table Content */}
          <div className="admin-table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Medication Name</th>
                  <th>Therapeutic Category</th>
                  <th>Stock Level</th>
                  <th>Status</th>
                  {canManagePharmacy && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={canManagePharmacy ? 5 : 4} style={{ textAlign: 'center', padding: '40px' }}>Loading pharmacy inventory...</td>
                  </tr>
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={canManagePharmacy ? 5 : 4} style={{ textAlign: 'center', padding: '40px', color: 'var(--admin-text-muted)' }}>
                      No medications found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map(med => {
                    const isLow = med.stock > 0 && med.stock <= 10;
                    const isOut = med.stock === 0 || med.status === 'out_of_stock';
                    return (
                      <tr key={med.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Pill size={16} color="var(--admin-accent, #38bdf8)" style={{ flexShrink: 0 }} />
                            <div>
                              <strong style={{ fontSize: '0.96rem', color: 'var(--admin-text)' }}>
                                {med.name}
                              </strong>
                              {med.generic_name && (
                                <div style={{ color: 'var(--admin-text-muted)', fontSize: '0.8rem' }}>
                                  ({med.generic_name})
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span style={{
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            background: 'rgba(56, 189, 248, 0.1)',
                            color: 'var(--admin-accent, #38bdf8)',
                            border: '1px solid rgba(56, 189, 248, 0.2)'
                          }}>
                            {med.category || 'General'}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{
                              fontSize: '1rem',
                              fontWeight: 700,
                              color: isOut ? '#ef4444' : isLow ? '#f59e0b' : '#22c55e'
                            }}>
                              {med.stock.toLocaleString()}
                            </span>
                            <span style={{ color: 'var(--admin-text-muted)', fontSize: '0.8rem' }}>units</span>
                            {isLow && (
                              <span style={{
                                padding: '2px 6px', borderRadius: 4, fontSize: '0.7rem',
                                background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b',
                                fontWeight: 600
                              }}>
                                LOW
                              </span>
                            )}
                            {isOut && (
                              <span style={{
                                padding: '2px 6px', borderRadius: 4, fontSize: '0.7rem',
                                background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444',
                                fontWeight: 600
                              }}>
                                DEPLETED
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '4px 10px',
                              borderRadius: 12,
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              border: isOut ? '1px solid rgba(239, 68, 68, 0.4)' : isLow ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid rgba(34, 197, 94, 0.4)',
                              background: isOut ? 'rgba(239, 68, 68, 0.15)' : isLow ? 'rgba(245, 158, 11, 0.15)' : 'rgba(34, 197, 94, 0.15)',
                              color: isOut ? '#ef4444' : isLow ? '#f59e0b' : '#22c55e'
                            }}
                          >
                            <span style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: isOut ? '#ef4444' : isLow ? '#f59e0b' : '#22c55e'
                            }} />
                            {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'Active'}
                          </span>
                        </td>
                        {canManagePharmacy && (
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                              <button
                                className="admin-action-btn edit"
                                style={{ color: '#22c55e', borderColor: 'rgba(34, 197, 94, 0.3)' }}
                                onClick={() => openRestockModal(med)}
                                title="Restock Stock Level"
                              >
                                <PackagePlus size={15} />
                              </button>
                              <button
                                className="admin-action-btn edit"
                                onClick={() => openEditModal(med)}
                                title="Edit Details"
                              >
                                <Pencil size={15} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <Pagination
            currentPage={currentPage}
            totalItems={totalItems}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            itemName="medications"
          />
        </div>
      )}

      {/* ── TAB 2: Pending Pickups ── */}
      {activeTab === 'pickups' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Pickup Search */}
          <div className="admin-search-box" style={{ maxWidth: 360, margin: 0 }}>
            <Search size={16} />
            <input
              type="text"
              placeholder="Search patient, doctor, or medication..."
              value={pickupSearch}
              onChange={e => setPickupSearch(e.target.value)}
            />
          </div>

          {filteredPickups.length === 0 ? (
            <div className="admin-table-card" style={{ textAlign: 'center', padding: 48, color: 'var(--admin-text-muted)' }}>
              <CheckCircle2 size={40} style={{ marginBottom: 12, opacity: 0.5, color: '#22c55e' }} />
              <p style={{ fontSize: '1rem', margin: 0, fontWeight: 600, color: 'var(--admin-text)' }}>
                No pending prescriptions to dispense.
              </p>
              <p style={{ fontSize: '0.85rem', margin: '4px 0 0', color: 'var(--admin-text-muted)' }}>
                All in-hospital and discharge prescriptions have been fulfilled.
              </p>
            </div>
          ) : (
            filteredPickups.map(rx => (
              <div
                key={rx.id}
                className="admin-table-card"
                style={{
                  padding: 20,
                  marginBottom: 16,
                  minHeight: 'auto',
                  borderLeft: `4px solid ${rx.type === 'discharge' ? '#f59e0b' : 'var(--admin-accent, #38bdf8)'}`
                }}
              >
                {/* Prescription Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--admin-text)' }}>
                        {rx.patient?.first_name} {rx.patient?.last_name}
                      </span>
                      <span style={{
                        background: rx.type === 'discharge' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(56, 189, 248, 0.15)',
                        color: rx.type === 'discharge' ? '#f59e0b' : 'var(--admin-accent, #38bdf8)',
                        border: `1px solid ${rx.type === 'discharge' ? 'rgba(245, 158, 11, 0.3)' : 'rgba(56, 189, 248, 0.3)'}`,
                        padding: '2px 10px', borderRadius: 9999, fontSize: '0.75rem', fontWeight: 700, textTransform: 'capitalize',
                      }}>
                        {rx.type}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--admin-text-muted)' }}>
                      Prescribed by: Dr. {rx.doctor?.first_name} {rx.doctor?.last_name} · {new Date(rx.created_at || rx.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted)', fontWeight: 600 }}>
                    Rx #{rx.id}
                  </span>
                </div>

                {/* Items Table */}
                <div className="admin-table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Medication</th>
                        <th>Dosage</th>
                        <th>Frequency</th>
                        <th>Duration</th>
                        <th>Route</th>
                        <th style={{ textAlign: 'right' }}>{canManagePharmacy ? 'Action' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(rx.items || []).map(item => (
                        <tr key={item.id}>
                          <td>
                            <strong style={{ color: 'var(--admin-text)' }}>{item.medication_name}</strong>
                          </td>
                          <td>{item.dosage}</td>
                          <td>{item.frequency}x {item.frequency_unit}</td>
                          <td>{item.duration}</td>
                          <td style={{ textTransform: 'capitalize' }}>{item.route}</td>
                          <td style={{ textAlign: 'right' }}>
                            {item.dispensed ? (
                              <span style={{
                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', padding: '4px 10px',
                                borderRadius: 9999, fontSize: '0.78rem', fontWeight: 700
                              }}>
                                <CheckCircle2 size={13} /> Dispensed
                              </span>
                            ) : canManagePharmacy ? (
                              <button
                                className="btn-add"
                                style={{ fontSize: '0.8rem', padding: '6px 14px', background: 'var(--admin-accent, #38bdf8)' }}
                                onClick={() => openDispenseModal(rx, item)}
                              >
                                <Minus size={14} /> Dispense
                              </button>
                            ) : (
                              <span style={{
                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', padding: '4px 10px',
                                borderRadius: 9999, fontSize: '0.78rem', fontWeight: 700
                              }}>
                                Pending Pickup
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Add / Edit Medication Modal ── */}
      {canManagePharmacy && (modal === 'add' || modal === 'edit') && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h3>{modal === 'add' ? 'Catalog New Medication' : `Edit ${selectedMed?.name}`}</h3>
              <button className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleFormSubmit} className="modal-form">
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

                <div className="modal-form-group">
                  <label>Brand / Proprietary Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Biogesic 500mg, Amoxicillin"
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label>Generic / Active Chemical Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Paracetamol, Amoxicillin Trihydrate"
                    value={form.generic_name}
                    onChange={e => setForm({ ...form, generic_name: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label>Therapeutic Class</label>
                  <select
                    value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {modal === 'add' && (
                  <div className="modal-form-group">
                    <label>Initial Opening Stock (Units) *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.stock}
                      onChange={e => setForm({ ...form, stock: e.target.value })}
                    />
                  </div>
                )}

                <div className="modal-form-group">
                  <label>Clinical Notes / Indications</label>
                  <textarea
                    rows="3"
                    placeholder="e.g. Take with food. Caution with hepatic impairment."
                    value={form.description}
                    onChange={e => setForm({ ...form, description: e.target.value })}
                  />
                </div>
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
                  type="submit"
                  className="admin-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : modal === 'add' ? 'Catalog Drug' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Quick Restock Modal ── */}
      {canManagePharmacy && modal === 'restock' && selectedMed && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#22c55e' }}>
                <PackagePlus size={20} /> Replenish Stock
              </h3>
              <button className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleRestockSubmit} className="modal-form">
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

                <div style={{
                  padding: 12, background: 'var(--admin-sidebar-hover, rgba(255,255,255,0.03))',
                  border: '1px solid var(--admin-card-border)',
                  borderRadius: 8, marginBottom: 16, fontSize: '0.9rem'
                }}>
                  <div>Medication: <strong style={{ color: 'var(--admin-text)' }}>{selectedMed.name}</strong></div>
                  <div style={{ color: 'var(--admin-text-muted)', fontSize: '0.82rem', marginTop: 2 }}>
                    Current Stock: <strong style={{ color: 'var(--admin-accent, #38bdf8)' }}>{selectedMed.stock} units</strong>
                  </div>
                </div>

                <div className="modal-form-group">
                  <label>Quantity to Add (Units) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={restockQty}
                    onChange={e => setRestockQty(e.target.value)}
                    placeholder="e.g. 50"
                  />
                </div>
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
                  type="submit"
                  className="admin-btn-primary"
                  style={{ background: '#22c55e', borderColor: '#22c55e' }}
                  disabled={submitting}
                >
                  {submitting ? 'Updating...' : `Confirm +${restockQty} Units`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Dispense Medication Modal ── */}
      {canManagePharmacy && dispenseModal && (
        <div className="modal-overlay" onClick={() => setDispenseModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--admin-accent, #38bdf8)' }}>
                <ShoppingCart size={20} /> Dispense Medication
              </h3>
              <button className="modal-close" onClick={() => setDispenseModal(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleDispenseSubmit} className="modal-form">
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

                <div style={{
                  padding: 12, background: 'var(--admin-sidebar-hover, rgba(255,255,255,0.03))',
                  border: '1px solid var(--admin-card-border)',
                  borderRadius: 8, marginBottom: 16, fontSize: '0.88rem'
                }}>
                  <p style={{ margin: 0, color: 'var(--admin-text-muted)' }}>
                    Patient: <strong style={{ color: 'var(--admin-text)' }}>{dispenseModal.patientName}</strong>
                  </p>
                  <p style={{ margin: '4px 0 0', color: 'var(--admin-text-muted)' }}>
                    Prescribed: <strong style={{ color: 'var(--admin-text)' }}>{dispenseModal.medicationName}</strong> ({dispenseModal.dosage})
                  </p>
                  {dispenseModal.matchedMed && (
                    <div style={{
                      marginTop: 8, padding: '6px 10px', borderRadius: 6,
                      background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.25)',
                      fontSize: '0.8rem', color: 'var(--admin-accent, #38bdf8)', display: 'flex', alignItems: 'center', gap: 6
                    }}>
                      <Sparkles size={14} style={{ flexShrink: 0 }} />
                      <span>
                        Match: <strong>{dispenseModal.matchedMed.name}</strong> (Available: <strong>{dispenseModal.matchedMed.stock}</strong> units)
                      </span>
                    </div>
                  )}
                </div>

                <div className="modal-form-group">
                  <label>Select Inventory Item *</label>
                  <select
                    value={dispenseForm.medication_id}
                    onChange={e => setDispenseForm({ ...dispenseForm, medication_id: e.target.value })}
                    required
                  >
                    <option value="">Select from inventory…</option>
                    {medications.filter(m => m.stock > 0).map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.generic_name ? `(${m.generic_name})` : ''} — Stock: {m.stock}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="modal-form-group" style={{ marginTop: 12 }}>
                  <label>Quantity to Dispense *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={dispenseForm.quantity}
                    onChange={e => setDispenseForm({ ...dispenseForm, quantity: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setDispenseModal(null)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Dispensing...' : 'Confirm Dispense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
