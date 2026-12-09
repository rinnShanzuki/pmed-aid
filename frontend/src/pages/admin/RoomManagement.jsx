import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { usePortalSync } from '../../hooks/usePortalSync';
import { useAuth } from '../../hooks/useAuth';
import {
  Bed, Plus, Pencil, Trash2, X, Search, CheckCircle2,
  AlertCircle, Building2, Sparkles, LayoutGrid, List, Users
} from 'lucide-react';
import Pagination from '../../components/common/Pagination';
import { validateRoomNumber } from '../../utils/validation';

const ROOM_TYPES = [
  { value: 'female_ward', label: 'Female Ward', badgeColor: '#ec4899' },
  { value: 'male_ward', label: 'Male Ward', badgeColor: '#3b82f6' },
  { value: 'philhealth_ward', label: 'PhilHealth Ward', badgeColor: '#0ea5e9' },
  { value: 'pedia_ward', label: 'Pedia Ward (≤18 yrs)', badgeColor: '#8b5cf6' },
  { value: 'isolation', label: 'Isolation Room', badgeColor: '#f59e0b' },
  { value: 'mangyan_ward', label: 'Mangyan Ward (Flexible)', badgeColor: '#10b981' },
];

const LEGACY_TYPE_MAP = {
  ward: { label: 'General Ward', badgeColor: '#3b82f6' },
  semi_private: { label: 'Semi-Private', badgeColor: '#8b5cf6' },
  private: { label: 'Private Room', badgeColor: '#10b981' },
};

const ROOM_TABS = [
  { id: 'all', label: 'All Wards' },
  { id: 'female_ward', label: 'Female Ward' },
  { id: 'male_ward', label: 'Male Ward' },
  { id: 'philhealth_ward', label: 'PhilHealth' },
  { id: 'pedia_ward', label: 'Pedia' },
  { id: 'isolation', label: 'Isolation' },
  { id: 'mangyan_ward', label: 'Mangyan' },
];

const INITIAL_FORM = {
  room_number: '',
  room_type: 'female_ward',
  capacity: 3,
  is_flexible: false,
  max_age: '',
  description: '',
  bed_labels: 'Bed 1, Bed 2, Bed 3',
};

function getTypeMeta(roomType) {
  return (
    ROOM_TYPES.find((t) => t.value === roomType) ||
    LEGACY_TYPE_MAP[roomType] || { label: roomType || 'Ward', badgeColor: '#64748b' }
  );
}

export default function RoomManagement() {
  const { user } = useAuth();
  // Room/bed deletion is admin-only on the API; Information Desk can add, edit and manage beds.
  const canDelete = user?.role === 'admin';
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState('heatmap'); // 'heatmap' or 'table'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const [modal, setModal] = useState(null); // 'add' | 'edit' | 'delete' | 'manage_beds'
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [newBedLabel, setNewBedLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchRooms = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const { data } = await api.get('/rooms');
      const list = data.data || [];
      setRooms(list);
      setSelectedRoom((prev) => (prev ? list.find((r) => r.id === prev.id) || prev : null));
    } catch (err) {
      console.error('Failed to load rooms:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  usePortalSync(['admission:created', 'admission:discharged', 'admission:room_transferred', 'admission:external_transferred', 'room:updated'], () => {
    fetchRooms(true);
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [search, typeFilter, statusFilter]);

  function openAddModal() {
    setForm(INITIAL_FORM);
    setError('');
    setModal('add');
  }

  function openEditModal(room) {
    setSelectedRoom(room);
    setForm({
      room_number: room.room_number,
      room_type: room.room_type,
      capacity: room.capacity ?? (room.beds?.length || 1),
      is_flexible: Boolean(room.is_flexible),
      max_age: room.max_age ?? '',
      description: room.description || '',
      bed_labels: '',
    });
    setError('');
    setModal('edit');
  }

  function openManageBedsModal(room) {
    setSelectedRoom(room);
    setNewBedLabel('');
    setError('');
    setModal('manage_beds');
  }

  function openDeleteModal(room) {
    setSelectedRoom(room);
    setError('');
    setModal('delete');
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError('');
    const roomErr = validateRoomNumber(form.room_number);
    if (roomErr) {
      setError(roomErr);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        room_number: form.room_number.trim(),
        room_type: form.room_type,
        capacity: form.is_flexible ? 0 : parseInt(form.capacity, 10) || 1,
        is_flexible: Boolean(form.is_flexible),
        max_age: form.max_age !== '' ? parseInt(form.max_age, 10) : null,
        description: form.description?.trim() || null,
        price_per_day: 0,
      };

      if (modal === 'add') {
        if (!form.is_flexible && form.bed_labels.trim()) {
          payload.beds = form.bed_labels
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        }
        await api.post('/rooms', payload);
        setSuccess('Room and beds successfully created.');
      } else if (modal === 'edit') {
        await api.put(`/rooms/${selectedRoom.id}`, payload);
        setSuccess('Room successfully updated.');
      }
      setModal(null);
      fetchRooms();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Operation failed. Please check your input.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteRoom() {
    setError('');
    setSubmitting(true);
    try {
      await api.delete(`/rooms/${selectedRoom.id}`);
      setSuccess(`Room ${selectedRoom.room_number} deleted successfully.`);
      setModal(null);
      fetchRooms();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete room.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddBed(e) {
    e.preventDefault();
    if (!newBedLabel.trim() || !selectedRoom) return;
    setError('');
    setSubmitting(true);
    try {
      await api.post(`/rooms/${selectedRoom.id}/beds`, { bed_number: newBedLabel.trim() });
      setNewBedLabel('');
      await fetchRooms(true);
      setSuccess(`Bed "${newBedLabel.trim()}" added to ${selectedRoom.room_number}.`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add bed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleBedOccupancy(bed) {
    setError('');
    try {
      await api.put(`/rooms/beds/${bed.id}`, { is_occupied: !bed.is_occupied });
      await fetchRooms(true);
      setSuccess(`${bed.bed_number} status updated.`);
      setTimeout(() => setSuccess(''), 2500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update bed status.');
    }
  }

  async function handleDeleteBed(bed) {
    setError('');
    try {
      await api.delete(`/rooms/beds/${bed.id}`);
      await fetchRooms(true);
      setSuccess(`${bed.bed_number} deleted.`);
      setTimeout(() => setSuccess(''), 2500);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot delete occupied bed.');
    }
  }

  // Filter & Pagination
  const filteredRooms = rooms.filter((r) => {
    const matchesSearch =
      !search ||
      r.room_number.toLowerCase().includes(search.toLowerCase()) ||
      (r.description || '').toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === 'all' || r.room_type === typeFilter;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'available' && (!r.is_occupied || r.is_flexible)) ||
      (statusFilter === 'occupied' && r.is_occupied);
    return matchesSearch && matchesType && matchesStatus;
  });

  const totalItems = filteredRooms.length;
  const paginatedRooms = filteredRooms.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Summary KPIs across fixed beds + flexible ward admissions
  const totalRoomsCount = rooms.length;
  const allFixedBeds = rooms.flatMap((r) => (r.is_flexible ? [] : r.beds || []));
  const totalFixedBedsCount = allFixedBeds.length;
  const occupiedFixedBedsCount = allFixedBeds.filter((b) => b.is_occupied).length;
  const availableFixedBedsCount = totalFixedBedsCount - occupiedFixedBedsCount;
  const flexibleOccupantsCount = rooms
    .filter((r) => r.is_flexible)
    .reduce((acc, r) => acc + (r.admissions?.length || 0), 0);
  const occupancyRate =
    totalFixedBedsCount > 0 ? Math.round((occupiedFixedBedsCount / totalFixedBedsCount) * 100) : 0;

  return (
    <div className="admin-page-container">
      {/* ── Floorplan Saturation Legend ── */}
      {viewMode === 'heatmap' && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            padding: '12px 20px',
            background: 'var(--search-box-bg, #f8fafc)',
            border: '1px solid var(--admin-card-border, #e2e8f0)',
            borderRadius: 10,
            marginBottom: 20,
            fontSize: '0.82rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, color: 'var(--admin-text, #0f172a)' }}>
              RUR Hospital Bed Capacity:
            </span>
            <span style={{ color: 'var(--admin-text-muted, #64748b)' }}>
              {totalRoomsCount} Active Rooms/Wards &bull; {totalFixedBedsCount} Fixed Beds + Flexible Mangyan Ward
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(34, 197, 94, 0.15)', color: '#16a34a', fontWeight: 600 }}>
              ● Available Bed
            </span>
            <span style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.15)', color: '#dc2626', fontWeight: 600 }}>
              ● Occupied Bed
            </span>
            <span style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(16, 185, 129, 0.15)', color: '#059669', fontWeight: 600 }}>
              ● Flexible Ward
            </span>
          </div>
        </div>
      )}

      {/* ── Notifications ── */}
      {success && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            background: 'rgba(34, 197, 94, 0.15)',
            border: '1px solid rgba(34, 197, 94, 0.3)',
            color: '#22c55e',
            borderRadius: 10,
            marginBottom: 20,
            fontWeight: 500,
          }}
        >
          <CheckCircle2 size={18} /> {success}
        </div>
      )}

      {/* ── KPI Stat Cards ── */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Hospital Rooms &amp; Wards</label>
              <div className="stat-value">{totalRoomsCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(14, 165, 233, 0.15)', color: '#38bdf8' }}>
              <Building2 size={22} />
            </div>
          </div>
          <div className="stat-card-sub">{totalFixedBedsCount} numbered beds + flexible ward</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Available Beds</label>
              <div className="stat-value" style={{ color: '#22c55e' }}>{availableFixedBedsCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
              <Bed size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Ready for inpatient assignment</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Occupied Beds</label>
              <div className="stat-value" style={{ color: '#f59e0b' }}>
                {occupiedFixedBedsCount}
                {flexibleOccupantsCount > 0 ? ` (+${flexibleOccupantsCount})` : ''}
              </div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
              <AlertCircle size={22} />
            </div>
          </div>
          <div className="stat-card-sub">
            {flexibleOccupantsCount > 0
              ? `${flexibleOccupantsCount} in flexible Mangyan Ward`
              : 'Currently assigned to inpatients'}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Fixed Bed Occupancy</label>
              <div className="stat-value" style={{ color: occupancyRate > 80 ? '#ef4444' : '#6366f1' }}>
                {occupancyRate}%
              </div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8' }}>
              <Sparkles size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Across {totalFixedBedsCount} numbered beds</div>
        </div>
      </div>

      {/* ── Table / Heatmap Card ── */}
      <div className="admin-table-card">
        <div className="admin-table-controls">
          <div className="table-tabs" style={{ flexWrap: 'wrap' }}>
            {ROOM_TABS.map((tab) => {
              const isActive = typeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`table-tab-btn ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    setTypeFilter(tab.id);
                    setCurrentPage(1);
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="table-select"
            >
              <option value="all">All Statuses</option>
              <option value="available">Has Free Beds</option>
              <option value="occupied">Full Only</option>
            </select>

            <div className="admin-search-box" style={{ minWidth: 180, maxWidth: 260, margin: 0 }}>
              <Search size={16} />
              <input
                type="text"
                placeholder="Search room / ward..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 4, background: 'var(--search-box-bg, #f1f5f9)', padding: 3, borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
              <button
                type="button"
                onClick={() => setViewMode('heatmap')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: viewMode === 'heatmap' ? 'var(--admin-card-bg, #fff)' : 'transparent',
                  color: viewMode === 'heatmap' ? '#2563eb' : 'var(--admin-text-muted, #64748b)',
                  boxShadow: viewMode === 'heatmap' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                }}
              >
                <LayoutGrid size={15} /> Room &amp; Bed Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: viewMode === 'table' ? 'var(--admin-card-bg, #fff)' : 'transparent',
                  color: viewMode === 'table' ? '#2563eb' : 'var(--admin-text-muted, #64748b)',
                  boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                }}
              >
                <List size={15} /> Table List
              </button>
            </div>

            <button type="button" className="btn-add" onClick={openAddModal}>
              <Plus size={16} /> Add Room
            </button>
          </div>
        </div>

        {/* View Mode: Room & Bed Hierarchy Map vs Table */}
        {viewMode === 'heatmap' ? (
          <div style={{ padding: '24px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 18 }}>
            {loading ? (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '48px', color: '#94a3b8' }}>
                Loading rooms and beds...
              </div>
            ) : filteredRooms.length === 0 ? (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '48px', color: '#94a3b8' }}>
                No rooms found matching your search and filter criteria.
              </div>
            ) : (
              filteredRooms.map((room) => {
                const typeMeta = getTypeMeta(room.room_type);
                const beds = room.beds || [];
                const activeAdms = room.admissions || [];
                const occupiedBedsCount = room.is_flexible
                  ? activeAdms.length
                  : beds.filter((b) => b.is_occupied).length;
                const totalBedsCount = room.is_flexible ? activeAdms.length : beds.length;
                const rate = !room.is_flexible && totalBedsCount > 0 ? Math.round((occupiedBedsCount / totalBedsCount) * 100) : 0;

                return (
                  <div
                    key={room.id}
                    style={{
                      background: 'var(--search-box-bg, #f8fafc)',
                      border: '1px solid var(--admin-card-border, #e2e8f0)',
                      borderRadius: 12,
                      padding: '16px 18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    {/* Room Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ width: 9, height: 9, borderRadius: '50%', background: typeMeta.badgeColor, display: 'inline-block' }} />
                          <h4 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: 'var(--admin-text, #1e293b)' }}>
                            {room.room_number}
                          </h4>
                          {room.max_age && (
                            <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6' }}>
                              Ages ≤ {room.max_age}
                            </span>
                          )}
                        </div>
                        {room.description && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--admin-text-muted, #64748b)', marginTop: 4 }}>
                            {room.description}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {!room.is_flexible && (
                          <button
                            type="button"
                            className="admin-action-btn"
                            onClick={() => openManageBedsModal(room)}
                            title="Manage Beds"
                            style={{ width: 28, height: 28, background: 'rgba(56, 189, 248, 0.14)', color: '#0284c7', border: '1px solid rgba(56, 189, 248, 0.3)' }}
                          >
                            <Bed size={14} />
                          </button>
                        )}
                        <button className="admin-action-btn edit" onClick={() => openEditModal(room)} title="Edit Room" style={{ width: 28, height: 28 }}>
                          <Pencil size={13} />
                        </button>
                        {canDelete && (
                          <button className="admin-action-btn delete" onClick={() => openDeleteModal(room)} title="Delete Room" style={{ width: 28, height: 28 }}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Capacity Bar */}
                    {room.is_flexible ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 8, background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#059669', fontWeight: 600, fontSize: '0.84rem' }}>
                          <Users size={16} /> Flexible Kubo-Style Capacity (Multi-Occupancy)
                        </div>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#059669' }}>
                          {activeAdms.length} Admitted
                        </span>
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600 }}>
                          <span style={{ color: 'var(--admin-text-muted, #64748b)' }}>{typeMeta.label}</span>
                          <span style={{ color: rate >= 85 ? '#ef4444' : rate >= 50 ? '#d97706' : '#16a34a' }}>
                            {occupiedBedsCount} / {totalBedsCount} Beds Occupied ({rate}%)
                          </span>
                        </div>
                        <div style={{ height: 5, borderRadius: 3, background: 'rgba(148, 163, 184, 0.25)', overflow: 'hidden' }}>
                          <div
                            style={{
                              height: '100%',
                              width: `${rate}%`,
                              background: rate >= 85 ? '#ef4444' : rate >= 50 ? '#f59e0b' : '#22c55e',
                              transition: 'width 0.3s ease',
                            }}
                          />
                        </div>
                      </>
                    )}

                    {/* Beds List or Flexible Occupants */}
                    {room.is_flexible ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {activeAdms.length === 0 ? (
                          <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)', fontStyle: 'italic' }}>
                            No patients currently in Mangyan Ward.
                          </div>
                        ) : (
                          activeAdms.map((adm) => (
                            <div
                              key={adm.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                padding: '6px 10px',
                                borderRadius: 8,
                                background: 'var(--admin-card-bg, #fff)',
                                border: '1px solid var(--admin-card-border, #e2e8f0)',
                                fontSize: '0.8rem',
                              }}
                            >
                              <strong>
                                {adm.patient?.first_name} {adm.patient?.last_name}
                              </strong>
                              <span style={{ color: 'var(--admin-text-muted, #64748b)' }}>
                                {adm.doctor ? `Dr. ${adm.doctor.last_name}` : ''}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
                        {beds.map((bed) => {
                          const adm = activeAdms.find((a) => String(a.bed_id) === String(bed.id));
                          const occupantName = adm?.patient ? `${adm.patient.first_name} ${adm.patient.last_name}`.trim() : null;
                          return (
                            <div
                              key={bed.id}
                              style={{
                                padding: '8px 10px',
                                borderRadius: 8,
                                background: bed.is_occupied ? 'rgba(239, 68, 68, 0.08)' : 'rgba(34, 197, 94, 0.08)',
                                border: `1px solid ${bed.is_occupied ? 'rgba(239, 68, 68, 0.35)' : 'rgba(34, 197, 94, 0.35)'}`,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 4,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--admin-text, #1e293b)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Bed size={13} color={bed.is_occupied ? '#ef4444' : '#22c55e'} />
                                  {bed.bed_number}
                                </span>
                                <span
                                  style={{
                                    fontSize: '0.66rem',
                                    fontWeight: 700,
                                    padding: '2px 6px',
                                    borderRadius: 6,
                                    background: bed.is_occupied ? '#ef4444' : '#22c55e',
                                    color: '#fff',
                                  }}
                                >
                                  {bed.is_occupied ? 'Occupied' : 'Free'}
                                </span>
                              </div>
                              <div style={{ fontSize: '0.73rem', color: 'var(--admin-text-muted, #64748b)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={occupantName || ''}>
                                {occupantName || (bed.is_occupied ? 'Inpatient' : 'Ready')}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* Table List View */
          <>
            <div className="admin-table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Room / Ward Name</th>
                    <th>Classification</th>
                    <th>Beds / Capacity</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '40px' }}>Loading rooms...</td>
                    </tr>
                  ) : paginatedRooms.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                        No rooms found matching your search and filter criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedRooms.map((room) => {
                      const typeMeta = getTypeMeta(room.room_type);
                      const beds = room.beds || [];
                      const occupiedBeds = beds.filter((b) => b.is_occupied).length;
                      return (
                        <tr key={room.id}>
                          <td>
                            <strong style={{ fontSize: '0.98rem', color: '#38bdf8' }}>{room.room_number}</strong>
                            {room.max_age && (
                              <div style={{ fontSize: '0.74rem', color: '#8b5cf6' }}>Ages ≤ {room.max_age} yrs</div>
                            )}
                          </td>
                          <td>
                            <span
                              style={{
                                padding: '4px 10px',
                                borderRadius: 6,
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                background: `${typeMeta.badgeColor}22`,
                                color: typeMeta.badgeColor,
                                border: `1px solid ${typeMeta.badgeColor}44`,
                              }}
                            >
                              {typeMeta.label}
                            </span>
                          </td>
                          <td>
                            {room.is_flexible ? (
                              <span style={{ fontSize: '0.84rem', color: '#10b981', fontWeight: 600 }}>
                                Flexible ({room.admissions?.length || 0} active)
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.84rem', color: 'var(--admin-text, #1e293b)' }}>
                                {beds.map((b) => b.bed_number).join(', ') || `${room.capacity} beds`}
                              </span>
                            )}
                          </td>
                          <td>
                            {room.is_flexible ? (
                              <span className="badge active">Always Open</span>
                            ) : (
                              <span className={`badge ${room.is_occupied ? 'error' : 'active'}`}>
                                {occupiedBeds}/{beds.length} Occupied
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                              {!room.is_flexible && (
                                <button
                                  className="admin-action-btn"
                                  onClick={() => openManageBedsModal(room)}
                                  title="Manage Beds"
                                  style={{ background: 'rgba(56, 189, 248, 0.14)', color: '#0284c7' }}
                                >
                                  <Bed size={15} />
                                </button>
                              )}
                              <button className="admin-action-btn edit" onClick={() => openEditModal(room)} title="Edit Room">
                                <Pencil size={15} />
                              </button>
                              {canDelete && (
                                <button className="admin-action-btn delete" onClick={() => openDeleteModal(room)} title="Delete Room">
                                  <Trash2 size={15} />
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

            <Pagination
              currentPage={currentPage}
              totalItems={totalItems}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              itemName="rooms"
            />
          </>
        )}
      </div>

      {/* ── Add / Edit Room Modal ── */}
      {(modal === 'add' || modal === 'edit') && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <h3>{modal === 'add' ? 'Add New Hospital Room / Ward' : `Edit ${selectedRoom?.room_number}`}</h3>
              <button className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleFormSubmit} className="modal-form">
              <div className="modal-body">
                {error && (
                  <div style={{ padding: '10px 14px', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', borderRadius: 8, marginBottom: 14, fontSize: '0.88rem' }}>
                    {error}
                  </div>
                )}

                <div className="modal-form-group">
                  <label>Room / Ward Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Female Ward 1, Isolation Room"
                    value={form.room_number}
                    onChange={(e) => setForm({ ...form, room_number: e.target.value })}
                  />
                </div>

                <div className="modal-form-row">
                  <div className="modal-form-group">
                    <label>Ward Classification *</label>
                    <select
                      value={form.room_type}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          room_type: e.target.value,
                          is_flexible: e.target.value === 'mangyan_ward' ? true : form.is_flexible,
                        })
                      }
                    >
                      {ROOM_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="modal-form-group">
                    <label>Max Age Rule (Optional)</label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      placeholder="e.g. 18 for Pedia"
                      value={form.max_age}
                      onChange={(e) => setForm({ ...form, max_age: e.target.value })}
                    />
                  </div>
                </div>

                <div className="modal-form-group" style={{ marginTop: 4 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={form.is_flexible}
                      onChange={(e) => setForm({ ...form, is_flexible: e.target.checked })}
                      style={{ width: 16, height: 16 }}
                    />
                    Flexible multi-occupancy ward (no fixed bed limits, e.g. Mangyan Ward)
                  </label>
                </div>

                {modal === 'add' && !form.is_flexible && (
                  <div className="modal-form-group">
                    <label>Initial Bed Labels (comma-separated)</label>
                    <input
                      type="text"
                      placeholder="e.g. Bed 1, Bed 2, Bed 3"
                      value={form.bed_labels}
                      onChange={(e) => setForm({ ...form, bed_labels: e.target.value })}
                    />
                  </div>
                )}

                <div className="modal-form-group">
                  <label>Notes / Description</label>
                  <input
                    type="text"
                    placeholder="e.g. Communicable diseases and burn cases"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)} disabled={submitting}>
                  Cancel
                </button>
                <button type="submit" className="admin-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : modal === 'add' ? 'Create Room' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Manage Beds Modal ── */}
      {modal === 'manage_beds' && selectedRoom && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h3>Manage Beds — {selectedRoom.room_number}</h3>
              <button className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              {error && (
                <div style={{ padding: '10px 14px', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', borderRadius: 8, marginBottom: 14, fontSize: '0.88rem' }}>
                  {error}
                </div>
              )}

              <form onSubmit={handleAddBed} style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
                <input
                  type="text"
                  placeholder="New bed label (e.g. Bed 4)"
                  value={newBedLabel}
                  onChange={(e) => setNewBedLabel(e.target.value)}
                  style={{ flex: 1, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--admin-card-border, #cbd5e1)', background: 'var(--input-bg, #fff)', color: 'var(--text-main, #0f172a)' }}
                  required
                />
                <button type="submit" className="admin-btn-primary" disabled={submitting} style={{ whiteSpace: 'nowrap' }}>
                  <Plus size={16} /> Add Bed
                </button>
              </form>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(selectedRoom.beds || []).length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 20, color: '#94a3b8' }}>No beds configured yet.</div>
                ) : (
                  selectedRoom.beds.map((bed) => (
                    <div
                      key={bed.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: 'var(--search-box-bg, #f8fafc)',
                        border: '1px solid var(--admin-card-border, #e2e8f0)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Bed size={16} color={bed.is_occupied ? '#ef4444' : '#22c55e'} />
                        <strong>{bed.bed_number}</strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => handleToggleBedOccupancy(bed)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: 999,
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            background: bed.is_occupied ? 'rgba(239, 68, 68, 0.15)' : 'rgba(34, 197, 94, 0.15)',
                            color: bed.is_occupied ? '#ef4444' : '#16a34a',
                          }}
                        >
                          {bed.is_occupied ? 'Occupied' : 'Available'}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            className="admin-action-btn delete"
                            onClick={() => handleDeleteBed(bed)}
                            disabled={bed.is_occupied}
                            title={bed.is_occupied ? 'Free bed before deleting' : 'Delete Bed'}
                            style={{ width: 28, height: 28, opacity: bed.is_occupied ? 0.4 : 1 }}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirm Modal ── */}
      {modal === 'delete' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3 style={{ color: '#ef4444' }}>Confirm Room Deletion</h3>
              <button className="modal-close" onClick={() => setModal(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              {error && (
                <div style={{ padding: '10px 14px', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', borderRadius: 8, marginBottom: 14, fontSize: '0.88rem' }}>
                  {error}
                </div>
              )}
              <p style={{ margin: 0, fontSize: '0.95rem', lineHeight: 1.5, color: 'var(--admin-text, #1e293b)' }}>
                Are you sure you want to delete <strong>{selectedRoom?.room_number}</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="modal-footer">
              <button type="button" className="admin-btn-secondary" onClick={() => setModal(null)} disabled={submitting}>
                Cancel
              </button>
              <button type="button" className="admin-btn-danger" onClick={handleDeleteRoom} disabled={submitting} style={{ background: '#ef4444', color: '#fff' }}>
                {submitting ? 'Deleting...' : 'Delete Room'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
