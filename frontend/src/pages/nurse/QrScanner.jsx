import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { canUseMedicationScanner, parseNurseRoles } from '../../utils/nurseRole';
import { Scan, CheckCircle, AlertCircle, Pill, Camera, X, Clock } from 'lucide-react';
import { Html5QrcodeScanner, Html5QrcodeScanType } from 'html5-qrcode';

export default function QrScanner() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canScan = canUseMedicationScanner(user);
  const activeRoles = parseNurseRoles(user?.staff_position);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // { patient, schedules }
  const [error, setError] = useState('');
  const [successToast, setSuccessToast] = useState('');
  const [administeringId, setAdministeringId] = useState(null);
  const [scannerActive, setScannerActive] = useState(true);

  const scannerRef = useRef(null);
  const isProcessingRef = useRef(false);
  const resultRef = useRef(null);

  function stopCamera() {
    // Stop any active MediaStream tracks so the webcam hardware light turns off immediately
    try {
      const container = document.getElementById('qr-reader');
      const videos = container ? container.querySelectorAll('video') : [];
      videos.forEach((v) => {
        if (v.srcObject && typeof v.srcObject.getTracks === 'function') {
          v.srcObject.getTracks().forEach((track) => track.stop());
          v.srcObject = null;
        }
      });
    } catch (_) { }

    if (scannerRef.current) {
      const inst = scannerRef.current;
      scannerRef.current = null;
      inst.clear().catch(() => { });
    }
  }

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  async function processQrCode(qrString) {
    if (!qrString || !qrString.trim()) return;
    let cleanCode = qrString.trim();
    if (cleanCode.includes('code=')) {
      try {
        const parsed = new URL(cleanCode, window.location.origin);
        cleanCode = parsed.searchParams.get('code') || cleanCode;
      } catch (_) { }
    }

    try {
      setLoading(true);
      setError('');
      setResult(null);
      const { data } = await api.post('/qr-codes/scan', { code: cleanCode });

      // Fetch pending schedules for this patient
      const schedRes = await api.get('/schedules/patient/' + data.data.patient.id, { params: { status: 'pending' } });
      const allPending = schedRes.data?.data || [];

      let targetSchedules = [];
      if (allPending.length > 0) {
        const now = Date.now();

        // Find the schedule with the minimum time difference to the current time (nearest or current)
        let nearestSchedule = allPending[0];
        let minDiff = Math.abs(new Date(allPending[0].scheduled_time).getTime() - now);

        for (let i = 1; i < allPending.length; i++) {
          const diff = Math.abs(new Date(allPending[i].scheduled_time).getTime() - now);
          if (diff < minDiff) {
            minDiff = diff;
            nearestSchedule = allPending[i];
          }
        }

        const nearestTime = new Date(nearestSchedule.scheduled_time).getTime();

        // Include the nearest schedule, plus any other medications scheduled in the same round (within 30 mins)
        // Deduplicate so at most one dose per distinct medication / prescription item is shown
        const seenItems = new Set();
        targetSchedules = allPending
          .filter(s => {
            const sTime = new Date(s.scheduled_time).getTime();
            const isSameRound = Math.abs(sTime - nearestTime) <= 30 * 60 * 1000;
            const itemId = s.prescription_item_id || s.prescriptionItem?.id || s.id;
            if (isSameRound && !seenItems.has(itemId)) {
              seenItems.add(itemId);
              return true;
            }
            return false;
          })
          .sort((a, b) => new Date(a.scheduled_time) - new Date(b.scheduled_time));
      }

      setResult({ patient: data.data.patient, schedules: targetSchedules, qrCode: cleanCode });

      // Automatically turn camera off once scanning is completed
      stopCamera();
      setScannerActive(false);
    } catch (err) {
      stopCamera();
      setScannerActive(false);
      setError(err.response?.data?.message || 'Invalid or unassigned QR code.');
      isProcessingRef.current = false;
    } finally {
      setLoading(false);
    }
  }

  function closeModal() {
    setResult(null);
    isProcessingRef.current = false;
  }

  function restartScanner() {
    setError('');
    setResult(null);
    isProcessingRef.current = false;
    setScannerActive(true);
  }

  useEffect(() => {
    if (!canScan || !scannerActive) return;
    const timer = setTimeout(() => {
      const el = document.getElementById("qr-reader");
      if (!el) return;

      const scanner = new Html5QrcodeScanner("qr-reader", {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        supportedScanTypes: [Html5QrcodeScanType.SCAN_TYPE_CAMERA],
      }, false);
      scannerRef.current = scanner;

      scanner.render(
        async (decodedText) => {
          if (isProcessingRef.current || resultRef.current) return;
          isProcessingRef.current = true;
          stopCamera();
          setScannerActive(false);
          await processQrCode(decodedText);
        },
        () => {
          // ignore frame scan errors
        }
      );
    }, 150);

    return () => {
      clearTimeout(timer);
      stopCamera();
    };
  }, [canScan, scannerActive]);

  async function handleAdminister(id, medName = '') {
    try {
      setAdministeringId(id);
      await api.post(`/schedules/${id}/administer`, {
        notes: 'Administered via QR scan',
        qr_scan_reference: result?.qrCode || undefined,
      });

      const patientName = result?.patient ? `${result.patient.first_name} ${result.patient.last_name}` : 'Patient';
      setSuccessToast(`${medName ? `${medName} dose` : 'Dose'} administered successfully for ${patientName}!`);
      setTimeout(() => setSuccessToast(''), 4000);

      const remaining = (result?.schedules || []).filter(s => s.id !== id);
      if (remaining.length > 0) {
        setResult(prev => ({ ...prev, schedules: remaining }));
      } else {
        closeModal();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to administer dose.');
    } finally {
      setAdministeringId(null);
    }
  }

  if (!canScan) {
    const roleText = activeRoles.length > 0 ? activeRoles.join(' + ') : 'Off Duty';
    return (
      <div style={{ maxWidth: 640, margin: '32px auto', padding: '0 16px' }}>
        <div className="id-card" style={{ textAlign: 'center', padding: '40px 28px' }}>
          <Scan size={40} color="#64748b" style={{ marginBottom: 12 }} />
          <h3 style={{ margin: '0 0 8px', color: 'var(--admin-text)' }}>QR Scanner Is for Medication Nurse Only</h3>
          <p style={{ margin: '0 0 20px', color: 'var(--admin-text-muted)', fontSize: '0.9rem' }}>
            You are currently in <strong>{roleText}</strong> mode. Medication wristband scanning is only open when <strong>Medication Nurse</strong> is selected for your shift in <strong>My Duty Schedule</strong>.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate('/nurse/schedule')}
              style={{ padding: '10px 20px', borderRadius: 8 }}
            >
              Go to My Duty Schedule
            </button>
            <button
              type="button"
              className="action-btn outline"
              onClick={() => navigate('/nurse/patients')}
              style={{ padding: '10px 20px', borderRadius: 8 }}
            >
              Go to Ward Patients &amp; Activities
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="qr-scanner-page" style={{ maxWidth: 850, margin: '0 auto', padding: '24px 16px' }}>
      {/* Custom Styles */}
      <style>{`
        #qr-reader {
          border: none !important;
          border-radius: 16px;
          overflow: hidden;
        }
        #qr-reader__dashboard_section_csr span {
          display: flex !important;
          flex-direction: column;
          gap: 12px;
          align-items: center;
        }
        #qr-reader button {
          background-color: #3b82f6 !important;
          color: white !important;
          border: none !important;
          padding: 10px 24px !important;
          border-radius: 8px !important;
          font-weight: 600 !important;
          cursor: pointer !important;
          transition: all 0.2s ease !important;
          box-shadow: 0 4px 6px -1px rgba(59, 130, 246, 0.3) !important;
        }
        #qr-reader button:hover {
          background-color: #2563eb !important;
          transform: translateY(-1px);
          box-shadow: 0 6px 8px -1px rgba(59, 130, 246, 0.4) !important;
        }
        #qr-reader select {
          padding: 10px 16px !important;
          border-radius: 8px !important;
          border: 1px solid #cbd5e1 !important;
          outline: none !important;
          font-family: inherit !important;
          color: #334155 !important;
          background-color: white !important;
          cursor: pointer !important;
        }
        #qr-reader img {
          display: none !important;
        }
        #qr-reader__dashboard_section_swaplink {
          color: #3b82f6 !important;
          text-decoration: none !important;
          font-weight: 500 !important;
          margin-top: 12px !important;
          display: inline-block;
        }
        #qr-reader__dashboard_section_swaplink:hover {
          color: #2563eb !important;
          text-decoration: underline !important;
        }
        .pulse-icon {
          animation: pulse 2s infinite;
        }
        @keyframes pulse {
          0% { box-shadow: 0 0 0 0 rgba(14, 165, 233, 0.4); }
          70% { box-shadow: 0 0 0 15px rgba(14, 165, 233, 0); }
          100% { box-shadow: 0 0 0 0 rgba(14, 165, 233, 0); }
        }
        .input-group {
          display: flex;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 9999px;
          overflow: hidden;
          transition: all 0.2s ease;
          box-shadow: 0 2px 4px rgba(0,0,0,0.02);
        }
        .input-group:focus-within {
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(59,130,246,0.15);
        }
        .input-group input {
          border: none;
          background: transparent;
          padding: 14px 24px;
          flex: 1;
          outline: none;
          font-size: 1rem;
          color: #0f172a;
        }
        .input-group button {
          border: none;
          background: #3b82f6;
          color: white;
          font-weight: 600;
          padding: 0 32px;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .input-group button:hover:not(:disabled) {
          background: #2563eb;
        }
        .input-group button:disabled {
          background: #94a3b8;
          cursor: not-allowed;
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes modalSlideUp {
          from { opacity: 0; transform: translateY(24px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .nurse-qr-modal {
          width: min(560px, 100%) !important;
          max-height: min(88vh, 720px) !important;
          display: flex !important;
          flex-direction: column !important;
          overflow: hidden !important;
        }
        .nurse-qr-modal .modal-body {
          overflow-y: auto;
          flex: 1 1 auto;
          min-height: 0;
          padding: 18px 20px !important;
          gap: 14px !important;
        }
        .nurse-qr-modal .modal-header {
          padding: 18px 20px !important;
        }
        .nurse-qr-modal .modal-footer {
          padding: 14px 20px !important;
          justify-content: flex-end;
        }
        .qr-rights-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 9999px;
          font-size: 0.76rem;
          font-weight: 600;
          background: rgba(56, 189, 248, 0.12);
          border: 1px solid rgba(56, 189, 248, 0.28);
          color: var(--admin-text, #0c4a6e);
        }
        .qr-med-card-top {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .qr-med-verify-btn {
          width: 100%;
          justify-content: center;
          background: #10b981;
          color: #ffffff;
          border: none;
          padding: 11px 16px;
          border-radius: 10px;
          font-weight: 600;
          font-size: 0.9rem;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          box-shadow: 0 4px 10px rgba(16, 185, 129, 0.28);
          transition: opacity 0.15s ease, transform 0.15s ease;
        }
        @media (min-width: 540px) {
          .nurse-qr-modal .modal-body,
          .nurse-qr-modal .modal-header {
            padding: 20px 24px !important;
          }
          .nurse-qr-modal .modal-footer {
            padding: 14px 24px !important;
          }
          .qr-med-card-top {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
          }
          .qr-med-verify-btn {
            width: auto;
            flex-shrink: 0;
          }
        }
        @media (max-width: 640px) {
          .qr-scanner-page {
            padding: 0 !important;
          }
          .qr-scanner-card {
            padding: 16px 12px 14px !important;
            border-radius: 16px !important;
            margin-bottom: 0 !important;
          }
          .qr-scanner-header {
            margin-bottom: 16px !important;
          }
          .qr-scanner-icon {
            width: 44px !important;
            height: 44px !important;
            margin: 0 auto 8px !important;
          }
          .qr-scanner-icon svg {
            width: 22px !important;
            height: 22px !important;
          }
          .qr-scanner-title {
            font-size: 1.3rem !important;
            margin: 0 0 4px !important;
          }
          .qr-scanner-sub {
            font-size: 0.84rem !important;
            line-height: 1.35 !important;
            max-width: 300px !important;
          }
          .qr-scanner-box {
            max-width: 100% !important;
            margin: 0 auto !important;
            padding: 6px !important;
            border-radius: 16px !important;
          }
          .qr-scanner-badge {
            top: -10px !important;
            padding: 3px 12px !important;
            font-size: 0.68rem !important;
          }
          #qr-reader {
            border-radius: 12px !important;
          }
          #qr-reader__scan_region {
            min-height: 160px !important;
            max-height: 205px !important;
            overflow: hidden !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
          }
          #qr-reader__scan_region video {
            max-height: 205px !important;
            object-fit: cover !important;
            border-radius: 10px !important;
          }
          #qr-reader__dashboard {
            padding: 6px 4px 2px !important;
          }
          #qr-reader__dashboard_section,
          #qr-reader__dashboard_section_csr {
            padding: 2px 0 !important;
            margin: 0 !important;
          }
          #qr-reader__dashboard_section_csr > div {
            margin: 4px 0 !important;
          }
          #qr-reader button,
          #html5-qrcode-button-camera-start,
          #html5-qrcode-button-camera-stop,
          #html5-qrcode-button-camera-permission {
            padding: 7px 14px !important;
            font-size: 0.78rem !important;
            margin: 2px !important;
          }
        }
      `}</style>

      {/* Success Notification */}
      {successToast && (
        <div style={{
          maxWidth: 500,
          margin: '0 auto 24px',
          padding: '14px 20px',
          background: '#ecfdf5',
          color: '#065f46',
          border: '1px solid #a7f3d0',
          borderRadius: 12,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          textAlign: 'left',
          boxShadow: '0 4px 6px -1px rgba(16, 185, 129, 0.1)',
          animation: 'fadeIn 0.3s ease-out'
        }}>
          <CheckCircle size={22} color="#10b981" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, fontWeight: 600, fontSize: '0.95rem' }}>
            {successToast}
          </div>
          <button
            onClick={() => setSuccessToast('')}
            style={{ background: 'transparent', border: 'none', color: '#065f46', cursor: 'pointer', padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="id-card qr-scanner-card" style={{ textAlign: 'center', padding: '48px 32px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)' }}>

        {/* Header Section */}
        <div className="qr-scanner-header" style={{ marginBottom: 32 }}>
          <div className="pulse-icon qr-scanner-icon" style={{ width: 88, height: 88, background: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)', color: '#0284c7', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <Camera size={44} strokeWidth={2.5} />
          </div>
          <h2 className="qr-scanner-title" style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--admin-text, #0f172a)', margin: '0 0 12px', letterSpacing: '-0.5px' }}>Scan QR Code</h2>
          <p className="qr-scanner-sub" style={{ color: 'var(--admin-text-muted, #64748b)', fontSize: '1.05rem', maxWidth: 450, margin: '0 auto' }}>
            Point camera at the patient&apos;s wristband QR code.
          </p>
        </div>

        {/* Camera Scanner Box */}
        <div className="qr-scanner-box" style={{
          maxWidth: 500,
          margin: '0 auto 32px',
          borderRadius: 20,
          background: '#ffffff',
          padding: 8,
          boxShadow: '0 0 0 1px rgba(226, 232, 240, 1), 0 20px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)',
          position: 'relative'
        }}>
          <div className="qr-scanner-badge" style={{ position: 'absolute', top: -12, left: '50%', transform: 'translateX(-50%)', background: scannerActive ? '#3b82f6' : '#10b981', color: 'white', padding: '4px 16px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.5px', textTransform: 'uppercase', boxShadow: '0 2px 4px rgba(59,130,246,0.3)', zIndex: 10 }}>
            {scannerActive ? 'Scanner' : 'Camera Off'}
          </div>
          {scannerActive ? (
            <div id="qr-reader" style={{ width: '100%', background: '#f8fafc', borderRadius: 16 }}></div>
          ) : (
            <div style={{ padding: '44px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: 16 }}>
              <CheckCircle size={36} color="#10b981" style={{ marginBottom: 10 }} />
              <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a', marginBottom: 6 }}>
                {loading ? 'Verifying QR Code...' : 'Scanning Complete — Camera Turned Off'}
              </div>
              <p style={{ margin: '0 0 18px', fontSize: '0.86rem', color: '#64748b' }}>
                Camera has been automatically stopped. Click below when ready to scan another wristband.
              </p>
              <button
                type="button"
                className="btn-primary"
                onClick={restartScanner}
                disabled={loading}
                style={{ padding: '10px 20px', borderRadius: 10, display: 'inline-flex', alignItems: 'center', gap: 8 }}
              >
                <Camera size={16} /> Scan Another Wristband
              </button>
            </div>
          )}
        </div>


        {error && (
          <div style={{ maxWidth: 450, margin: '24px auto 0', padding: '16px 20px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 12, display: 'flex', alignItems: 'flex-start', gap: 12, textAlign: 'left', boxShadow: '0 4px 6px -1px rgba(220, 38, 38, 0.1)' }}>
            <AlertCircle size={24} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong style={{ display: 'block', marginBottom: 4 }}>Verification Failed</strong>
              <span style={{ fontSize: '0.95rem' }}>{error}</span>
            </div>
          </div>
        )}
      </div>

      {/* POPUP MODAL FOR ADMINISTERING MEDICATION */}
      {result && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            className="modal pmed-form-modal nurse-qr-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                <div style={{
                  width: 42,
                  height: 42,
                  background: '#10b981',
                  color: '#ffffff',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 10px rgba(16, 185, 129, 0.28)',
                  flexShrink: 0
                }}>
                  <CheckCircle size={22} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: '#10b981', fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Patient Verified
                  </div>
                  <h3 style={{ margin: '2px 0 0', fontSize: '1.2rem', fontWeight: 700, wordBreak: 'break-word' }}>
                    {result.patient.first_name} {result.patient.last_name}
                  </h3>
                  <p className="modal-subtitle">
                    Verify the 5 Rights before recording dose administration.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={closeModal}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="modal-body">
              {/* 5 Rights of Medication Administration Safety Check */}
              <div
                className="modal-patient-banner"
                style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
              >
                <div className="modal-section-title" style={{ margin: 0, color: '#38bdf8' }}>
                  5 Rights Safety Verification
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {['Right Patient', 'Right Drug', 'Right Dose', 'Right Route', 'Right Time'].map((right) => (
                    <span key={right} className="qr-rights-pill">
                      <CheckCircle size={12} color="#10b981" /> {right}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Pill size={16} color="#38bdf8" />
                <span className="modal-section-title" style={{ margin: 0 }}>
                  Current / Nearest Schedule
                </span>
              </div>

              {result.schedules.length === 0 ? (
                <div className="modal-subcard" style={{ textAlign: 'center', padding: '28px 18px' }}>
                  <div style={{
                    width: 48,
                    height: 48,
                    background: 'rgba(16, 185, 129, 0.14)',
                    color: '#10b981',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 10px'
                  }}>
                    <CheckCircle size={24} />
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--admin-text, #0f172a)', marginBottom: 4 }}>
                    All Clear!
                  </div>
                  <p style={{ color: 'var(--admin-text-muted, #64748b)', margin: 0, fontSize: '0.88rem' }}>
                    There are no pending medications for this patient at the moment.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {result.schedules.map(s => {
                    const isDueNow = Math.abs(new Date(s.scheduled_time).getTime() - Date.now()) <= 60 * 60 * 1000;
                    return (
                      <div
                        key={s.id}
                        className="modal-subcard"
                        style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '14px 16px' }}
                      >
                        <div className="qr-med-card-top">
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                              <span style={{ fontWeight: 700, color: 'var(--admin-text, #0f172a)', fontSize: '1.05rem', wordBreak: 'break-word' }}>
                                {s.prescriptionItem?.medication_name}
                              </span>
                              <span style={{
                                background: 'rgba(56, 189, 248, 0.16)',
                                color: '#38bdf8',
                                border: '1px solid rgba(56, 189, 248, 0.3)',
                                padding: '2px 8px',
                                borderRadius: 9999,
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                textTransform: 'uppercase'
                              }}>
                                {s.prescriptionItem?.route?.replace('_', ' ')}
                              </span>
                            </div>
                            <div style={{ color: 'var(--admin-text-muted, #64748b)', fontSize: '0.9rem' }}>
                              <strong style={{ color: 'var(--admin-text, #334155)' }}>Dosage:</strong> {s.prescriptionItem?.dosage}
                            </div>
                          </div>

                          <button
                            type="button"
                            className="qr-med-verify-btn"
                            style={{
                              cursor: administeringId === s.id ? 'not-allowed' : 'pointer',
                              opacity: administeringId === s.id ? 0.7 : 1,
                            }}
                            disabled={administeringId === s.id}
                            onClick={() => handleAdminister(s.id, s.prescriptionItem?.medication_name)}
                          >
                            <CheckCircle size={16} />
                            <span>{administeringId === s.id ? 'Recording...' : 'Verify & Record Administration'}</span>
                          </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            background: 'rgba(148, 163, 184, 0.12)',
                            border: '1px solid rgba(148, 163, 184, 0.2)',
                            padding: '4px 10px',
                            borderRadius: 6,
                            color: 'var(--admin-text-muted, #64748b)',
                            fontSize: '0.8rem'
                          }}>
                            <Clock size={13} />
                            Scheduled: {new Date(s.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          <span style={{
                            background: isDueNow ? 'rgba(16, 185, 129, 0.15)' : 'rgba(56, 189, 248, 0.14)',
                            color: isDueNow ? '#10b981' : '#38bdf8',
                            border: `1px solid ${isDueNow ? 'rgba(16, 185, 129, 0.35)' : 'rgba(56, 189, 248, 0.3)'}`,
                            padding: '3px 9px',
                            borderRadius: 9999,
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            textTransform: 'uppercase'
                          }}>
                            {isDueNow ? 'Due Now' : 'Nearest Schedule'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="modal-footer">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={closeModal}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

