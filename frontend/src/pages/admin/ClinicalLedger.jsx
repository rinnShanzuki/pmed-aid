import { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  ClipboardList, Search, Eye, X, Building, Stethoscope,
  Calendar, CheckCircle2, AlertCircle, Clock, UserCheck
} from 'lucide-react';
import Pagination from '../../components/common/Pagination';

export default function ClinicalLedger() {
  const [activeTab, setActiveTab] = useState('admissions'); // 'admissions' | 'consultations'
  
  // Admissions State
  const [admissions, setAdmissions] = useState([]);
  const [admissionFilter, setAdmissionFilter] = useState('all');
  
  // Consultations State
  const [consultations, setConsultations] = useState([]);
  const [consultationFilter, setConsultationFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;

  const [selectedRecord, setSelectedRecord] = useState(null);
  const [modalType, setModalType] = useState(null); // 'admission_view' | 'consultation_view'

  async function fetchData() {
    try {
      setLoading(true);
      const [admRes, consRes] = await Promise.all([
        api.get('/admissions'),
        api.get('/consultations')
      ]);
      setAdmissions(admRes.data.data || []);
      setConsultations(consRes.data.data || []);
    } catch (err) {
      console.error('Failed to fetch clinical ledger data:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, search, admissionFilter, consultationFilter]);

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

  // Filter Admissions
  const filteredAdmissions = admissions.filter(adm => {
    const pName = `${adm.patient?.first_name || ''} ${adm.patient?.last_name || ''}`.toLowerCase();
    const docName = `${adm.doctor?.first_name || ''} ${adm.doctor?.last_name || ''}`.toLowerCase();
    const roomNum = (adm.room?.room_number || '').toLowerCase();
    const matchesSearch = !search
      || pName.includes(search.toLowerCase())
      || docName.includes(search.toLowerCase())
      || roomNum.includes(search.toLowerCase());

    const matchesStatus = admissionFilter === 'all'
      || (admissionFilter === 'admitted' && adm.status === 'admitted' && !adm.discharge_requested)
      || (admissionFilter === 'awaiting_discharge' && adm.status === 'admitted' && adm.discharge_requested)
      || (admissionFilter === 'discharged' && adm.status === 'discharged');

    return matchesSearch && matchesStatus;
  });

  // Filter Consultations
  const filteredConsultations = consultations.filter(con => {
    const pName = `${con.patient?.first_name || ''} ${con.patient?.last_name || ''}`.toLowerCase();
    const docName = `${con.doctor?.first_name || ''} ${con.doctor?.last_name || ''}`.toLowerCase();
    const diag = (con.diagnosis || con.chief_complaint || '').toLowerCase();
    const matchesSearch = !search
      || pName.includes(search.toLowerCase())
      || docName.includes(search.toLowerCase())
      || diag.includes(search.toLowerCase());

    const matchesStatus = consultationFilter === 'all' || con.status === consultationFilter;
    return matchesSearch && matchesStatus;
  });

  const currentDataset = activeTab === 'admissions' ? filteredAdmissions : filteredConsultations;
  const totalItems = currentDataset.length;
  const paginatedItems = currentDataset.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Summary Counts
  const totalAdmittedCount = admissions.filter(a => a.status === 'admitted').length;
  const totalDischargedCount = admissions.filter(a => a.status === 'discharged').length;
  const totalCompletedOPD = consultations.filter(c => c.status === 'completed').length;
  const totalActiveOPD = consultations.filter(c => c.status === 'waiting' || c.status === 'in_progress').length;

  return (
    <div className="admin-page-container">
      {/* ── KPI Stat Cards ── */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Current Inpatients</label>
              <div className="stat-value" style={{ color: '#38bdf8' }}>{totalAdmittedCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}>
              <Building size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Occupying hospital beds</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Discharged Inpatients</label>
              <div className="stat-value" style={{ color: '#22c55e' }}>{totalDischargedCount}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
              <CheckCircle2 size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Completed hospital stays</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Active Consultation Queue</label>
              <div className="stat-value" style={{ color: '#f59e0b' }}>{totalActiveOPD}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
              <Clock size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Waiting / In-consultation</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-card-info">
              <label>Completed Consultations</label>
              <div className="stat-value" style={{ color: '#a855f7' }}>{totalCompletedOPD}</div>
            </div>
            <div className="stat-card-icon-box" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#a855f7' }}>
              <Stethoscope size={22} />
            </div>
          </div>
          <div className="stat-card-sub">Inpatient consultations done</div>
        </div>
      </div>

      {/* ── Table Card ── */}
      <div className="admin-table-card">
        {/* Master View Switcher (Admissions vs Consultations) */}
        <div style={{
          display: 'flex',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          padding: '16px 20px',
          background: 'rgba(255,255,255,0.01)',
          gap: 16
        }}>
          <button
            type="button"
            onClick={() => setActiveTab('admissions')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 18px',
              borderRadius: 10,
              fontSize: '0.95rem',
              fontWeight: 600,
              cursor: 'pointer',
              border: activeTab === 'admissions' ? '1px solid #38bdf8' : '1px solid transparent',
              background: activeTab === 'admissions' ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
              color: activeTab === 'admissions' ? '#38bdf8' : '#94a3b8'
            }}
          >
            <Building size={18} /> Inpatient Admissions ({admissions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('consultations')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 18px',
              borderRadius: 10,
              fontSize: '0.95rem',
              fontWeight: 600,
              cursor: 'pointer',
              border: activeTab === 'consultations' ? '1px solid #38bdf8' : '1px solid transparent',
              background: activeTab === 'consultations' ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
              color: activeTab === 'consultations' ? '#38bdf8' : '#94a3b8'
            }}
          >
            <Stethoscope size={18} /> Inpatient Consultations ({consultations.length})
          </button>
        </div>

        {/* Controls Bar */}
        <div className="admin-table-controls">
          {/* Sub Filters */}
          <div className="table-tabs">
            {activeTab === 'admissions' ? (
              [
                { id: 'all', label: 'All Admissions' },
                { id: 'admitted', label: 'Admitted' },
                { id: 'awaiting_discharge', label: 'Awaiting Discharge' },
                { id: 'discharged', label: 'Discharged' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`table-tab-btn ${admissionFilter === f.id ? 'active' : ''}`}
                  onClick={() => { setAdmissionFilter(f.id); setCurrentPage(1); }}
                >
                  {f.label}
                </button>
              ))
            ) : (
              [
                { id: 'all', label: 'All Consultations' },
                { id: 'waiting', label: 'Waiting' },
                { id: 'in_progress', label: 'In Progress' },
                { id: 'completed', label: 'Completed' },
                { id: 'admitted', label: 'Admitted' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`table-tab-btn ${consultationFilter === f.id ? 'active' : ''}`}
                  onClick={() => { setConsultationFilter(f.id); setCurrentPage(1); }}
                >
                  {f.label}
                </button>
              ))
            )}
          </div>

          {/* Search Box */}
          <div className="admin-search-box" style={{ minWidth: 220, maxWidth: 300, margin: 0 }}>
            <Search size={16} />
            <input
              type="text"
              placeholder={activeTab === 'admissions' ? "Search patient, doctor, room..." : "Search patient, doctor, diagnosis..."}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Table Content */}
        <div className="admin-table-responsive">
          {activeTab === 'admissions' ? (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Room / Ward</th>
                  <th>Attending Physician</th>
                  <th>Admission Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '40px' }}>Loading admissions...</td>
                  </tr>
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                      No inpatient admissions found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map(adm => {
                    const isDischargeReq = adm.status === 'admitted' && adm.discharge_requested;
                    return (
                      <tr key={adm.id}>
                        <td>
                          <div>
                            <strong style={{ fontSize: '0.94rem' }}>
                              {adm.patient?.first_name} {adm.patient?.last_name}
                            </strong>
                            <div style={{ color: '#94a3b8', fontSize: '0.78rem' }}>
                              Patient ID: #{adm.patient_id} • {adm.patient?.gender || 'N/A'}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span style={{ fontWeight: 600, color: '#38bdf8' }}>
                            Room {adm.room?.room_number || 'TBD'}
                          </span>
                          <span style={{ color: '#94a3b8', fontSize: '0.78rem', display: 'block', textTransform: 'capitalize' }}>
                            {adm.room?.room_type?.replace('_', ' ') || 'Ward'}
                          </span>
                        </td>
                        <td>
                          <div>
                            <strong>Dr. {adm.doctor?.first_name} {adm.doctor?.last_name}</strong>
                          </div>
                        </td>
                        <td style={{ fontSize: '0.84rem', color: '#94a3b8' }}>
                          {formatDate(adm.admission_date)}
                        </td>
                        <td>
                          <span style={{
                            padding: '4px 10px',
                            borderRadius: 12,
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            background: isDischargeReq
                              ? 'rgba(249, 115, 22, 0.15)'
                              : adm.status === 'admitted'
                                ? 'rgba(34, 197, 94, 0.15)'
                                : 'rgba(148, 163, 184, 0.15)',
                            color: isDischargeReq
                              ? '#f97316'
                              : adm.status === 'admitted'
                                ? '#22c55e'
                                : '#94a3b8',
                            border: isDischargeReq
                              ? '1px solid rgba(249, 115, 22, 0.3)'
                              : adm.status === 'admitted'
                                ? '1px solid rgba(34, 197, 94, 0.3)'
                                : '1px solid rgba(148, 163, 184, 0.3)',
                          }}>
                            {isDischargeReq ? 'Awaiting Discharge' : adm.status === 'admitted' ? 'Active Admission' : 'Discharged'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            className="admin-action-btn edit"
                            onClick={() => {
                              setSelectedRecord(adm);
                              setModalType('admission_view');
                            }}
                            title="View Full Admission Dossier"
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
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Attending Physician</th>
                  <th>Clinical Diagnosis / Chief Complaint</th>
                  <th>Consultation Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '40px' }}>Loading consultations...</td>
                  </tr>
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                      No inpatient consultations found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map(con => (
                    <tr key={con.id}>
                      <td>
                        <div>
                          <strong style={{ fontSize: '0.94rem' }}>
                            {con.patient?.first_name} {con.patient?.last_name}
                          </strong>
                          <div style={{ color: '#94a3b8', fontSize: '0.78rem' }}>
                            Patient #{con.patient_id}
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong>Dr. {con.doctor?.first_name} {con.doctor?.last_name}</strong>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.88rem', color: 'var(--text-main, #1e293b)' }}>
                          {con.diagnosis || con.chief_complaint || 'General Checkup'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.84rem', color: '#94a3b8' }}>
                        {formatDate(con.consultation_date || con.created_at)}
                      </td>
                      <td>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: 12,
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          background: con.status === 'completed'
                            ? 'rgba(34, 197, 94, 0.15)'
                            : con.status === 'admitted'
                              ? 'rgba(99, 102, 241, 0.15)'
                              : 'rgba(245, 158, 11, 0.15)',
                          color: con.status === 'completed'
                            ? '#22c55e'
                            : con.status === 'admitted'
                              ? '#818cf8'
                              : '#f59e0b',
                          border: con.status === 'completed'
                            ? '1px solid rgba(34, 197, 94, 0.3)'
                            : con.status === 'admitted'
                              ? '1px solid rgba(99, 102, 241, 0.3)'
                              : '1px solid rgba(245, 158, 11, 0.3)',
                          textTransform: 'capitalize'
                        }}>
                          {con.status?.replace('_', ' ')}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          className="admin-action-btn edit"
                          onClick={() => {
                            setSelectedRecord(con);
                            setModalType('consultation_view');
                          }}
                          title="View Consultation Record"
                        >
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination (7 items per page) */}
        <Pagination
          currentPage={currentPage}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          itemName={activeTab}
        />
      </div>

      {/* ── Admission Record Modal ── */}
      {modalType === 'admission_view' && selectedRecord && (
        <div className="modal-overlay" onClick={() => setModalType(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Building size={18} style={{ color: '#38bdf8' }} /> Inpatient Admission Dossier #{selectedRecord.id}
              </h3>
              <button className="modal-close" onClick={() => setModalType(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14,
                padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 10,
                marginBottom: 16, fontSize: '0.88rem'
              }}>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>PATIENT</span>
                  <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                    {selectedRecord.patient?.first_name} {selectedRecord.patient?.last_name}
                  </div>
                </div>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>ROOM / WARD</span>
                  <div style={{ fontWeight: 700, color: '#38bdf8' }}>
                    Room {selectedRecord.room?.room_number} ({selectedRecord.room?.room_type?.toUpperCase()})
                  </div>
                </div>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>ATTENDING PHYSICIAN</span>
                  <div>Dr. {selectedRecord.doctor?.first_name} {selectedRecord.doctor?.last_name}</div>
                </div>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>ADMISSION DATE</span>
                  <div>{formatDate(selectedRecord.admission_date)}</div>
                </div>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>STATUS</span>
                  <div style={{ textTransform: 'capitalize', fontWeight: 600 }}>{selectedRecord.status}</div>
                </div>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>DISCHARGE DATE</span>
                  <div>{formatDate(selectedRecord.discharge_date)}</div>
                </div>
              </div>

              {selectedRecord.final_diagnosis && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', color: '#94a3b8', fontSize: '0.82rem', marginBottom: 4 }}>
                    Final Clinical Diagnosis:
                  </label>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: '0.9rem' }}>
                    {selectedRecord.final_diagnosis}
                  </div>
                </div>
              )}

              {selectedRecord.discharge_summary && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', color: '#94a3b8', fontSize: '0.82rem', marginBottom: 4 }}>
                    Discharge Summary / Instructions:
                  </label>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: '0.9rem' }}>
                    {selectedRecord.discharge_summary}
                  </div>
                </div>
              )}

              {selectedRecord.notes && (
                <div>
                  <label style={{ display: 'block', color: '#94a3b8', fontSize: '0.82rem', marginBottom: 4 }}>
                    Attending Notes:
                  </label>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: '0.9rem' }}>
                    {selectedRecord.notes}
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="admin-btn-primary"
                onClick={() => setModalType(null)}
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Consultation Record Modal ── */}
      {modalType === 'consultation_view' && selectedRecord && (
        <div className="modal-overlay" onClick={() => setModalType(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 580 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Stethoscope size={18} style={{ color: '#38bdf8' }} /> Inpatient Consultation #{selectedRecord.id}
              </h3>
              <button className="modal-close" onClick={() => setModalType(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14,
                padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 10,
                marginBottom: 16, fontSize: '0.88rem'
              }}>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>PATIENT</span>
                  <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                    {selectedRecord.patient?.first_name} {selectedRecord.patient?.last_name}
                  </div>
                </div>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>ATTENDING DOCTOR</span>
                  <div>Dr. {selectedRecord.doctor?.first_name} {selectedRecord.doctor?.last_name}</div>
                </div>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>ENCOUNTER DATE</span>
                  <div>{formatDate(selectedRecord.consultation_date || selectedRecord.created_at)}</div>
                </div>
                <div>
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>STATUS</span>
                  <div style={{ textTransform: 'capitalize', fontWeight: 600 }}>{selectedRecord.status}</div>
                </div>
              </div>

              {selectedRecord.chief_complaint && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', color: '#94a3b8', fontSize: '0.82rem', marginBottom: 4 }}>
                    Chief Complaint:
                  </label>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: '0.9rem' }}>
                    {selectedRecord.chief_complaint}
                  </div>
                </div>
              )}

              {selectedRecord.diagnosis && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', color: '#94a3b8', fontSize: '0.82rem', marginBottom: 4 }}>
                    Doctor's Diagnosis:
                  </label>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: '0.9rem' }}>
                    {selectedRecord.diagnosis}
                  </div>
                </div>
              )}

              {selectedRecord.notes && (
                <div>
                  <label style={{ display: 'block', color: '#94a3b8', fontSize: '0.82rem', marginBottom: 4 }}>
                    Clinical Notes:
                  </label>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: '0.9rem' }}>
                    {selectedRecord.notes}
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="admin-btn-primary"
                onClick={() => setModalType(null)}
              >
                Close Encounter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
