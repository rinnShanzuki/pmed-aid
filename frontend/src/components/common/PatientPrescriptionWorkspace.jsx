import { ArrowLeft, Calendar, CheckCircle2, Eye, FileSignature, Pill, Printer, QrCode, Stethoscope } from 'lucide-react';
import { formatRxDateTime, getPrescriptionPurposeLabel } from '../../utils/prescriptionGrouping';

function OrderRowCard({ rx, onViewOrder, onPrintWristband, onPrintDischarge }) {
  const purpose = getPrescriptionPurposeLabel(rx);
  const items = Array.isArray(rx.items) ? rx.items : [];
  const isDischarge = rx.type === 'discharge';
  const canPrintAction = !['cancelled', 'pending_encoding'].includes(String(rx.status || '').toLowerCase());
  const isActiveHospital = canPrintAction && !isDischarge && !['completed', 'discharged'].includes(String(rx.status || '').toLowerCase());

  return (
    <div
      style={{
        border: '1px solid var(--admin-card-border, rgba(148,163,184,0.22))',
        borderRadius: 10,
        padding: '14px 16px',
        background: 'var(--search-box-bg, rgba(15, 23, 42, 0.35))',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '0.96rem', color: 'var(--admin-text, #f8fafc)' }}>Rx #{rx.id}</strong>
            <span className={`badge ${isDischarge ? 'discharged' : rx.type === 'outpatient' ? 'outpatient' : 'inpatient'}`}>
              {purpose}
            </span>
            <span className={`badge ${rx.status === 'pending_encoding' ? 'pending' : rx.status}`}>
              {rx.status === 'pending_encoding' ? 'Pending Encoding' : rx.status}
            </span>
            {rx.dispensed && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: 'rgba(16,185,129,0.14)',
                  color: '#10b981',
                }}
              >
                <CheckCircle2 size={12} /> Dispensed
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: '0.82rem', color: 'var(--admin-text-muted, #94a3b8)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Calendar size={13} /> {formatRxDateTime(rx)}
            </span>
            {rx.doctor && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Stethoscope size={13} /> {rx.doctor.first_name} {rx.doctor.last_name}
              </span>
            )}
            {rx.consultation_id && <span>Consultation #{rx.consultation_id}</span>}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isDischarge && canPrintAction && onPrintDischarge && (
            <button
              type="button"
              className="action-btn"
              onClick={() => onPrintDischarge(rx)}
              style={{ background: '#10b981', color: '#fff', minHeight: 34, padding: '6px 12px', fontSize: '0.8rem' }}
            >
              <Printer size={14} style={{ marginRight: 5 }} /> Print Sheet
            </button>
          )}
          {isActiveHospital && onPrintWristband && (
            <button
              type="button"
              className="action-btn outline"
              onClick={() => onPrintWristband(rx)}
              style={{ minHeight: 34, padding: '6px 12px', fontSize: '0.8rem' }}
            >
              <QrCode size={14} style={{ marginRight: 5 }} /> Print QR
            </button>
          )}
          <button
            type="button"
            className="action-btn outline"
            onClick={() => onViewOrder(rx.id)}
            style={{ minHeight: 34, padding: '6px 12px', fontSize: '0.8rem' }}
          >
            <Eye size={14} style={{ marginRight: 5 }} /> View Details
          </button>
        </div>
      </div>

      {items.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {items.map((it) => (
            <div
              key={it.id || `${rx.id}-${it.medication_name}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 10px',
                borderRadius: 8,
                background: 'var(--admin-card-bg, rgba(15,23,42,0.55))',
                border: '1px solid var(--admin-card-border, rgba(148,163,184,0.2))',
                fontSize: '0.82rem',
                color: 'var(--admin-text, #f8fafc)',
              }}
            >
              <Pill size={13} color="#38bdf8" />
              <strong>{it.medication_name}</strong>
              <span style={{ color: 'var(--admin-text-muted, #94a3b8)' }}>
                {it.dosage} • {it.frequency}x {it.frequency_unit} • {it.duration} ({it.route})
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: '0.82rem', color: 'var(--admin-text-muted, #94a3b8)', fontStyle: 'italic' }}>
          No medication items recorded.
        </div>
      )}
    </div>
  );
}

export default function PatientPrescriptionWorkspace({
  group,
  onBack,
  onViewOrder,
  onPrintWristband,
  onPrintDischarge,
}) {
  if (!group) return null;

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', paddingBottom: 40 }}>
      <button
        type="button"
        onClick={onBack}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          background: 'none',
          border: 'none',
          color: 'var(--admin-text-muted, #64748b)',
          cursor: 'pointer',
          padding: '10px 0',
          fontSize: '0.94rem',
          fontWeight: 600,
          marginBottom: 14,
        }}
      >
        <ArrowLeft size={18} /> Back to Prescriptions
      </button>

      <div className="id-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            background: 'var(--search-box-bg, #0f172a)',
            padding: '20px 24px',
            borderBottom: '1px solid var(--divider-color, rgba(148,163,184,0.18))',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: 'rgba(56, 189, 248, 0.14)',
                color: '#38bdf8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <FileSignature size={24} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: 'var(--admin-text, #f8fafc)' }}>
                {group.patientName}
              </h2>
              <div style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted, #94a3b8)', marginTop: 3 }}>
                Patient ID #{group.patientId} • {group.totalOrders} Prescription Order(s) • {group.totalItems} Medication Item(s)
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {group.inHospitalCount > 0 && (
              <span className="badge inpatient">{group.inHospitalCount} In-Hospital</span>
            )}
            {group.dischargeCount > 0 && (
              <span className="badge discharged">{group.dischargeCount} Discharge</span>
            )}
            {group.outpatientCount > 0 && (
              <span className="badge outpatient">{group.outpatientCount} Outpatient</span>
            )}
          </div>
        </div>

        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 22 }}>
          {group.confinementGroups.map((conf) => (
            <div
              key={conf.key}
              style={{
                border: '1px solid var(--admin-card-border, rgba(148,163,184,0.22))',
                borderRadius: 12,
                padding: '16px 18px',
                background: 'var(--admin-card-bg, rgba(15,23,42,0.25))',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  paddingBottom: 10,
                  borderBottom: '1px solid var(--admin-card-border, rgba(148,163,184,0.18))',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--admin-text, #f8fafc)' }}>
                    {conf.label}
                    {conf.roomStr ? ` • ${conf.roomStr}` : ''}
                  </div>
                  {conf.admissionDate && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted, #94a3b8)', marginTop: 2 }}>
                      Admitted: {new Date(conf.admissionDate).toLocaleDateString()}
                      {conf.dischargeDate ? ` • Discharged: ${new Date(conf.dischargeDate).toLocaleDateString()}` : ''}
                    </div>
                  )}
                </div>
                {conf.status && <span className={`badge ${conf.status}`}>{conf.status}</span>}
              </div>

              {conf.inHospitalOrders.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                      color: '#38bdf8',
                    }}
                  >
                    In-Hospital Orders ({conf.inHospitalOrders.length})
                  </div>
                  {conf.inHospitalOrders.map((rx) => (
                    <OrderRowCard
                      key={rx.id}
                      rx={rx}
                      onViewOrder={onViewOrder}
                      onPrintWristband={onPrintWristband}
                      onPrintDischarge={onPrintDischarge}
                    />
                  ))}
                </div>
              )}

              {conf.dischargeOrders.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                      color: '#10b981',
                    }}
                  >
                    Discharge / Home Medications ({conf.dischargeOrders.length})
                  </div>
                  {conf.dischargeOrders.map((rx) => (
                    <OrderRowCard
                      key={rx.id}
                      rx={rx}
                      onViewOrder={onViewOrder}
                      onPrintWristband={onPrintWristband}
                      onPrintDischarge={onPrintDischarge}
                    />
                  ))}
                </div>
              )}

              {conf.otherOrders.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                      color: 'var(--admin-text-muted, #94a3b8)',
                    }}
                  >
                    Outpatient Orders ({conf.otherOrders.length})
                  </div>
                  {conf.otherOrders.map((rx) => (
                    <OrderRowCard
                      key={rx.id}
                      rx={rx}
                      onViewOrder={onViewOrder}
                      onPrintWristband={onPrintWristband}
                      onPrintDischarge={onPrintDischarge}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
