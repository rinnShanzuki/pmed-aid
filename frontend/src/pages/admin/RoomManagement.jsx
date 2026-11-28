import { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  Bed, Plus, Pencil, Trash2, X, Search, CheckCircle2,
  AlertCircle, Building2, ShieldAlert, Sparkles, LayoutGrid, List
} from 'lucide-react';
import Pagination from '../../components/common/Pagination';

const ROOM_TYPES = [
  { value: 'ward', label: 'General Ward', badgeColor: '#3b82f6' },
  { value: 'semi_private', label: 'Semi-Private', badgeColor: '#8b5cf6' },
  { value: 'private', label: 'Private Room', badgeColor: '#10b981' },
  { value: 'icu', label: 'Intensive Care Unit (ICU)', badgeColor: '#ef4444' }
];

const ROOM_TABS = [
  { id: 'all', label: 'All Types' },
  { id: 'ward', label: 'Ward' },
  { id: 'semi_private', label: 'Semi-Private' },
  { id: 'private', label: 'Private' },
  { id: 'icu', label: 'ICU' }
];

const INITIAL_FORM = {
  room_number: '',
  room_type: 'ward',
  is_occupied: false
};

export default function RoomManagement() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState('heatmap'); // 'heatmap' or 'table'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;

  const [modal, setModal] = useState(null); // 'add' | 'edit' | 'delete'
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function fetchRooms() {
    try {
      setLoading(true);
      const { data } = await api.get('/rooms');
      setRooms(data.data || []);
    } catch (err) {
      console.error('Failed to load rooms:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchRooms();
  }, []);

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
      is_occupied: room.is_occupied
    });
    setError('');
    setModal('edit');
  }

  function openDeleteModal(room) {
    setSelectedRoom(room);
    setError('');
    setModal('delete');
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (modal === 'add') {
        await api.post('/rooms', {
          ...form,
          price_per_day: 0
        });
        setSuccess('Room successfully created.');
      } else if (modal === 'edit') {
        await api.put(`/rooms/${selectedRoom.id}`, {
          ...form,
          price_per_day: 0
        });
        setSuccess('Room successfully updated.');
      }
      setModal(null);
      fetchRooms();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Operation failed. Please check your input.');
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

  async function toggleRoomOccupancy(room) {
    try {
      await api.put(`/rooms/${room.id}`, {
        is_occupied: !room.is_occupied
      });
      setSuccess(`Room ${room.room_number} status updated to ${!room.is_occupied ? 'Occupied' : 'Available'}.`);
      fetchRooms();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error(err);
    }
  }

  // Filter & Pagination
  const filteredRooms = rooms.filter(r => {
    const matchesSearch = !search || r.room_number.toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === 'all' || r.room_type === typeFilter;
    const matchesStatus = statusFilter === 'all'
      || (statusFilter === 'available' && !r.is_occupied)
      || (statusFilter === 'occupied' && r.is_occupied);
    return matchesSearch && matchesType && matchesStatus;
  });

  const totalItems = filteredRooms.length;
  const paginatedRooms = filteredRooms.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Summary KPIs
  const totalRoomsCount = rooms.length;
  const occupiedCount = rooms.filter(r => r.is_occupied).length;
  const availableCount = totalRoomsCount - occupiedCount;
  const occupancyRate = totalRoomsCount > 0 ? Math.round((occupiedCount / totalRoomsCount) * 100) : 0;

  return (
    <div className="admin-page-container">
      {/* ── Page Header & View Toggle ── */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 16,
        marginBottom: 20,
        padding: '20px 24px',
        background: 'var(--admin-card-bg, #ffffff)',
        border: '1px solid var(--admin-card-border, #e2e8f0)',
        borderRadius: 14,
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(99, 102, 241, 0.2))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#0ea5e9'
          }}>
            <LayoutGrid size={24} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: 'var(--admin-text, #0f172a)' }}>
              Hospital Ward & Bed Occupancy Floorplan Heat Map
            </h2>
            <p style={{ margin: '3px 0 0 0', fontSize: '0.85rem', color: 'var(--admin-text-muted, #64748b)' }}>
              Real-time spatial floorplan, department bed distribution, and live occupancy status across all hospital wards
            </p>
          </div>
        </div>

        {/* View Switcher */}
        <div style={{
          display: 'flex',
          gap: 6,
          background: 'var(--search-box-bg, #f1f5f9)',
          padding: 4,
          borderRadius: 10,
          border: '1px solid var(--admin-card-border, #e2e8f0)'
        }}>
          <button
            type="button"
            onClick={() => setViewMode('heatmap')}
            style={{
              padding: '9px 18px',
              borderRadius: 8,
              border: 'none',
              fontSize: '0.88rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: viewMode === 'heatmap' ? '#2563eb' : 'transparent',
              color: viewMode === 'heatmap' ? '#ffffff' : 'var(--admin-text-muted, #64748b)',
              boxShadow: viewMode === 'heatmap' ? '0 2px 8px rgba(37, 99, 235, 0.35)' : 'none',
              transition: 'all 0.2s ease'
            }}
          >
            <LayoutGrid size={16} /> Floorplan Heat Map
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            style={{
              padding: '9px 18px',
              borderRadius: 8,
              border: 'none',
              fontSize: '0.88rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: viewMode === 'table' ? '#2563eb' : 'transparent',
              color: viewMode === 'table' ? '#ffffff' : 'var(--admin-text-muted, #64748b)',
              boxShadow: viewMode === 'table' ? '0 2px 8px rgba(37, 99, 235, 0.35)' : 'none',
              transition: 'all 0.2s ease'
            }}
          >
            <List size={16} /> Table List View
          </button>
        </div>
      </div>

      {/* ── Floorplan Saturation Legend (When in Heatmap view) ── */}
      {viewMode === 'heatmap' && (
        <div style={{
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
          fontSize: '0.82rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, color: 'var(--admin-text, #0f172a)' }}>Capacity Saturation Scale:</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
              <span style={{ color: 'var(--admin-text-muted, #64748b)' }}>&lt; 60% Saturation (Optimal Capacity Available)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }} />
              <span style={{ color: 'var(--admin-text-muted, #64748b)' }}>60% - 84% Saturation (Moderate Capacity)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
              <span style={{ color: 'var(--admin-text-muted, #64748b)' }}>&ge; 85% Saturation (Surge / Critical Warning)</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(34, 197, 94, 0.15)', color: '#16a34a', fontWeight: 600 }}>
              ● Bed Available
            </span>
            <span style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.15)', color: '#dc2626', fontWeight: 600 }}>
              ● Bed Occupied
            </span>
          </div>
        </div>
      )}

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
              <label>Total Hospital Rooms</label>
              <div className="stat-value">{totalRoomsCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(14, 165, 233, 0.15)', color: '#38bdf8' }}>
              <Building2 size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Active hospital capacity</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Available Beds</label>
              <div className="stat-value" style={{ color: '#22c55e' }}>{availableCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
              <Bed size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Ready for patient admission</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Occupied Beds</label>
              <div className="stat-value" style={{ color: '#f59e0b' }}>{occupiedCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
              <AlertCircle size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Currently assigned to inpatients</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Bed Occupancy Rate</label>
              <div className="stat-value" style={{ color: occupancyRate > 80 ? '#ef4444' : '#6366f1' }}>
                {occupancyRate}%
              </div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8' }}>
              <Sparkles size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Utilization benchmark</div>
        </div>
      </div>

      {/* ── Table Card ── */}
      <div className="admin-table-card">
        {/* Controls Bar */}
        <div className="admin-table-controls">
          {/* Category Tabs */}
          <div className="table-tabs">
            {ROOM_TABS.map(tab => {
              const isActive = typeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`table-tab-btn ${isActive ? 'active' : ''}`}
                  onClick={() => { setTypeFilter(tab.id); setCurrentPage(1); }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Status Select */}
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              className="table-select"
            >
              <option value="all">All Statuses</option>
              <option value="available">Available Only</option>
              <option value="occupied">Occupied Only</option>
            </select>

            {/* Search Input */}
            <div className="admin-search-box" style={{ minWidth: 180, maxWidth: 260, margin: 0 }}>
              <Search size={16} />
              <input
                type="text"
                placeholder="Search room no..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            {/* View Mode Toggle: Heatmap vs Table */}
            <div style={{ display: 'flex', gap: 4, background: 'var(--search-box-bg, #f1f5f9)', padding: 3, borderRadius: 8, border: '1px solid var(--admin-card-border, #e2e8f0)' }}>
              <button
                type="button"
                onClick={() => setViewMode('heatmap')}
                title="Interactive Ward Bed Occupancy Heat Map"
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
                  boxShadow: viewMode === 'heatmap' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                }}
              >
                <LayoutGrid size={15} /> Ward Heat Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title="Tabular Room List"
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
                  boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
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

        {/* View Mode: Floorplan Heat Map View vs Table View */}
        {viewMode === 'heatmap' ? (
          <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: '48px', color: '#94a3b8' }}>Loading ward heat map...</div>
            ) : filteredRooms.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px', color: '#94a3b8' }}>
                No rooms found matching your search and filter criteria.
              </div>
            ) : (
              ROOM_TYPES.map(typeObj => {
                const wardRooms = filteredRooms.filter(r => r.room_type === typeObj.value);
                if (wardRooms.length === 0 && typeFilter !== 'all') return null;
                const wardOccupied = wardRooms.filter(r => r.is_occupied).length;
                const wardTotal = wardRooms.length;
                const wardRate = wardTotal > 0 ? Math.round((wardOccupied / wardTotal) * 100) : 0;

                return (
                  <div
                    key={typeObj.value}
                    style={{
                      background: 'var(--search-box-bg, #f8fafc)',
                      border: '1px solid var(--admin-card-border, #e2e8f0)',
                      borderRadius: 12,
                      padding: '18px 20px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 14
                    }}
                  >
                    {/* Ward Header & Saturation Indicator */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: typeObj.badgeColor }} />
                        <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--admin-text, #1e293b)' }}>
                          {typeObj.label}
                        </h4>
                        <span style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)' }}>
                          ({wardTotal} {wardTotal === 1 ? 'bed' : 'beds'})
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          padding: '4px 10px',
                          borderRadius: 9999,
                          background: wardRate > 80 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(34, 197, 94, 0.15)',
                          color: wardRate > 80 ? '#ef4444' : '#16a34a',
                          border: `1px solid ${wardRate > 80 ? 'rgba(239, 68, 68, 0.35)' : 'rgba(34, 197, 94, 0.35)'}`
                        }}>
                          {wardOccupied} / {wardTotal} Occupied ({wardRate}% Saturation)
                        </span>
                      </div>
                    </div>

                    {/* Ward Saturation Progress Bar */}
                    <div style={{ height: 6, borderRadius: 3, background: 'rgba(226, 232, 240, 0.6)', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.max(wardRate, 0)}%`,
                          background: wardRate > 80 ? '#ef4444' : wardRate > 50 ? '#f59e0b' : '#22c55e',
                          borderRadius: 3,
                          transition: 'width 0.4s ease-out'
                        }}
                      />
                    </div>

                    {/* Interactive Bed Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12, marginTop: 4 }}>
                      {wardRooms.map(room => (
                        <div
                          key={room.id}
                          style={{
                            background: room.is_occupied ? 'rgba(239, 68, 68, 0.08)' : 'rgba(34, 197, 94, 0.08)',
                            border: `1px solid ${room.is_occupied ? 'rgba(239, 68, 68, 0.35)' : 'rgba(34, 197, 94, 0.35)'}`,
                            borderRadius: 10,
                            padding: '14px 16px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: 12,
                            transition: 'all 0.15s ease',
                          }}
                          className="hover-card"
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <Bed size={18} style={{ color: room.is_occupied ? '#ef4444' : '#22c55e' }} />
                              <strong style={{ fontSize: '0.92rem', color: 'var(--admin-text, #1e293b)' }}>
                                {room.room_number.startsWith('Room') ? room.room_number : `Room ${room.room_number}`}
                              </strong>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleRoomOccupancy(room)}
                              title="Click to toggle bed status"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: 8,
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                border: 'none',
                                background: room.is_occupied ? '#ef4444' : '#22c55e',
                                color: '#ffffff'
                              }}
                            >
                              <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#ffffff' }} />
                              {room.is_occupied ? 'Occupied' : 'Available'}
                            </button>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid rgba(226, 232, 240, 0.4)' }}>
                            <span style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted, #64748b)' }}>
                              {room.is_occupied ? 'Inpatient in stay' : 'Ready for intake'}
                            </span>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                className="admin-action-btn edit"
                                onClick={() => openEditModal(room)}
                                title="Edit Room"
                                style={{ width: 26, height: 26 }}
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                className="admin-action-btn delete"
                                onClick={() => openDeleteModal(room)}
                                title="Delete Room"
                                style={{ width: 26, height: 26 }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}

            {/* Heat Map Legend */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 20, fontSize: '0.8rem', color: 'var(--admin-text-muted, #64748b)', padding: '8px 4px' }}>
              <span style={{ fontWeight: 600 }}>Floorplan Heat Legend:</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: '#22c55e' }} /> 0% Saturation (Available)
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: '#ef4444' }} /> 100% Saturation (Occupied)
              </span>
            </div>
          </div>
        ) : (
          /* Table Content */
          <>
            <div className="admin-table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Room Number</th>
                    <th>Ward Classification</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="4" style={{ textAlign: 'center', padding: '40px' }}>Loading rooms...</td>
                    </tr>
                  ) : paginatedRooms.length === 0 ? (
                    <tr>
                      <td colSpan="4" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                        No rooms found matching your search and filter criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedRooms.map(room => {
                      const typeObj = ROOM_TYPES.find(t => t.value === room.room_type);
                      return (
                        <tr key={room.id}>
                          <td>
                            <strong style={{ fontSize: '1rem', color: '#38bdf8' }}>
                              {room.room_number.startsWith('Room') ? room.room_number : `Room ${room.room_number}`}
                            </strong>
                          </td>
                          <td>
                            <span style={{
                              padding: '4px 10px',
                              borderRadius: 6,
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              background: `${typeObj?.badgeColor || '#38bdf8'}22`,
                              color: typeObj?.badgeColor || '#38bdf8',
                              border: `1px solid ${typeObj?.badgeColor || '#38bdf8'}44`
                            }}>
                              {typeObj?.label || room.room_type}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              onClick={() => toggleRoomOccupancy(room)}
                              title="Click to toggle status"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '4px 10px',
                                borderRadius: 12,
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                border: room.is_occupied ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(34, 197, 94, 0.4)',
                                background: room.is_occupied ? 'rgba(239, 68, 68, 0.15)' : 'rgba(34, 197, 94, 0.15)',
                                color: room.is_occupied ? '#ef4444' : '#22c55e'
                              }}
                            >
                              <span style={{
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                background: room.is_occupied ? '#ef4444' : '#22c55e'
                              }} />
                              {room.is_occupied ? 'Occupied' : 'Available'}
                            </button>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                              <button
                                className="admin-action-btn edit"
                                onClick={() => openEditModal(room)}
                                title="Edit Room"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                className="admin-action-btn delete"
                                onClick={() => openDeleteModal(room)}
                                title="Delete Room"
                              >
                                <Trash2 size={15} />
                              </button>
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
              itemName="rooms"
            />
          </>
        )}
      </div>

      {/* ── Add / Edit Modal ── */}
      {(modal === 'add' || modal === 'edit') && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h3>{modal === 'add' ? 'Add New Hospital Room' : `Edit Room ${selectedRoom?.room_number}`}</h3>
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
                  <label>Room Number / Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 101, 202-A, ICU-01"
                    value={form.room_number}
                    onChange={e => setForm({ ...form, room_number: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label>Ward Classification *</label>
                  <select
                    value={form.room_type}
                    onChange={e => setForm({ ...form, room_type: e.target.value })}
                  >
                    {ROOM_TYPES.map(t => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>

                <div className="modal-form-group" style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                  <input
                    type="checkbox"
                    id="is_occupied"
                    checked={form.is_occupied}
                    onChange={e => setForm({ ...form, is_occupied: e.target.checked })}
                    style={{ width: 18, height: 18, cursor: 'pointer' }}
                  />
                  <label htmlFor="is_occupied" style={{ margin: 0, cursor: 'pointer', fontWeight: 500 }}>
                    Mark room as currently occupied
                  </label>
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
                  {submitting ? 'Saving...' : modal === 'add' ? 'Create Room' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Modal ── */}
      {modal === 'delete' && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#ef4444' }}>
                <ShieldAlert size={20} /> Delete Room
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
              <p style={{ color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6 }}>
                Are you sure you want to permanently delete <strong>Room {selectedRoom?.room_number}</strong>?
                {selectedRoom?.is_occupied && (
                  <span style={{ display: 'block', color: '#ef4444', marginTop: 8, fontWeight: 600 }}>
                    Warning: This room is marked as occupied. Please ensure any inpatient has been discharged before deleting.
                  </span>
                )}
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
                onClick={handleDeleteRoom}
                disabled={submitting}
              >
                {submitting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
