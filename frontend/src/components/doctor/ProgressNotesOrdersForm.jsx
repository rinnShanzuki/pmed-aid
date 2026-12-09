import React from 'react';

export const IVF_OPTIONS = [
  'PNSS',
  'D5 0.9 NaCl',
  'D5IMB',
  'D5W',
  'D10W',
  'Plain LR',
  'D5LR',
  'D5NR',
  'D5NM',
  'Mannitol',
];

export const DIAGNOSTIC_OPTIONS = [
  'CBC w/ Platelet',
  'Urinalysis',
  'Fecalysis',
  'Serum Electrolyte',
  'Blood Typing',
  'Occult Blood',
  'FBS',
  'RBS',
  'HBA1C',
  'CHEM 5,8,10',
  'Lipid Profile',
  'Dengue Duo',
  'CXR',
  'ECG',
  'Typhoid',
  'HBsAg',
  'Syphilis',
  "Gram's Stain",
  'Others',
];

export function createEmptyDoctorOrders(initial = {}) {
  const existing = initial && typeof initial === 'object' ? initial : {};
  const now = new Date();
  const defaultDate = now.toISOString().split('T')[0];
  const defaultTime = now.toTimeString().slice(0, 5);

  return {
    note_date: existing.note_date || defaultDate,
    note_time: existing.note_time || defaultTime,
    signs_symptoms: existing.signs_symptoms || '',
    admit_to_service: existing.admit_to_service || '',
    secure_consent: Boolean(existing.secure_consent),
    diet_type: existing.diet_type || '',
    npo_hours: existing.npo_hours || '',
    diet_others: existing.diet_others || '',
    vs_frequency: existing.vs_frequency || '',
    io_frequency: existing.io_frequency || '',
    order_other_notes: existing.order_other_notes || '',
    ivf_fluids: Array.isArray(existing.ivf_fluids) ? existing.ivf_fluids : [],
    ivf_rate: existing.ivf_rate || '',
    ivf_unit: existing.ivf_unit || 'gtts/min',
    ivf_others: existing.ivf_others || '',
    diagnostics: Array.isArray(existing.diagnostics) ? existing.diagnostics : [],
    diagnostics_others: existing.diagnostics_others || '',
    medicines_anst_notes: existing.medicines_anst_notes || '',
  };
}

const cardStyle = {
  background: 'var(--search-box-bg)',
  border: '1px solid var(--admin-card-border)',
  borderRadius: '12px',
  padding: '0.95rem 1.05rem',
};

const headerStyle = {
  fontSize: '0.8rem',
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: 'var(--admin-text-muted)',
  marginBottom: '0.65rem',
};

const checkboxLabelStyle = (checked, readOnly, accent = '#3b82f6') => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.4rem',
  padding: '0.32rem 0.56rem',
  borderRadius: '8px',
  border: `1px solid ${checked ? accent : 'var(--admin-card-border)'}`,
  background: checked ? 'rgba(59, 130, 246, 0.14)' : 'var(--admin-card-bg)',
  color: 'var(--admin-text)',
  fontSize: '0.8rem',
  cursor: readOnly ? 'default' : 'pointer',
  userSelect: 'none',
});

export default function ProgressNotesOrdersForm({
  value,
  onChange,
  progressNotes,
  onProgressNotesChange,
  treatmentPlan,
  onTreatmentPlanChange,
  vitals,
  onVitalsChange,
  isInitialAdmission = false,
  readOnly = false,
}) {
  const data = createEmptyDoctorOrders(value);

  const updateField = (field, nextVal) => {
    if (readOnly || !onChange) return;
    onChange({ ...data, [field]: nextVal });
  };

  const toggleArrayItem = (field, item) => {
    if (readOnly || !onChange) return;
    const list = Array.isArray(data[field]) ? data[field] : [];
    const exists = list.includes(item);
    const next = exists ? list.filter((x) => x !== item) : [...list, item];
    onChange({ ...data, [field]: next });
  };

  const handleVitalChange = (key, val) => {
    if (readOnly || !onVitalsChange) return;
    const next = { ...(vitals || {}), [key]: val };
    if (key === 'hr') next.pr = val;
    onVitalsChange(next);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1rem', alignItems: 'stretch' }}>
      {/* LEFT COLUMN: PROGRESS NOTES */}
      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', minWidth: 0 }}>
        <div style={headerStyle}>Doctors Progress Notes</div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.65rem', marginBottom: '0.75rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginBottom: '0.2rem' }}>Date</label>
            <input
              type="date"
              className="form-input"
              value={data.note_date}
              disabled={readOnly}
              onChange={(e) => updateField('note_date', e.target.value)}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginBottom: '0.2rem' }}>Time</label>
            <input
              type="time"
              className="form-input"
              value={data.note_time}
              disabled={readOnly}
              onChange={(e) => updateField('note_time', e.target.value)}
            />
          </div>
        </div>

        {vitals && (
          <div style={{
            padding: '0.65rem',
            borderRadius: '10px',
            background: 'var(--admin-card-bg)',
            border: '1px solid var(--admin-card-border)',
            marginBottom: '0.75rem',
          }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--admin-text-muted)', marginBottom: '0.45rem' }}>
              Current Vital Signs
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: '0.5rem' }}>
              {[
                { key: 'bp', label: 'BP', placeholder: '120/80' },
                { key: 'hr', label: 'CR / HR', placeholder: '80' },
                { key: 'rr', label: 'RR', placeholder: '20' },
                { key: 'temp', label: 'Temp (°C)', placeholder: '36.5' },
                { key: 'o2_sat', label: 'O2 Sat (%)', placeholder: '98' },
                { key: 'wt', label: 'Weight (kg)', placeholder: '65' },
              ].map((vf) => (
                <div key={vf.key}>
                  <label style={{ display: 'block', fontSize: '0.7rem', color: 'var(--admin-text-muted)', marginBottom: '0.15rem' }}>
                    {vf.label}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={vitals[vf.key] || (vf.key === 'hr' ? vitals.pr || '' : '')}
                    disabled={readOnly}
                    onChange={(e) => handleVitalChange(vf.key, e.target.value)}
                    placeholder={vf.placeholder}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="form-group">
          <label>Signs / Symptoms</label>
          <textarea
            className="form-textarea"
            rows={2}
            value={data.signs_symptoms}
            disabled={readOnly}
            onChange={(e) => updateField('signs_symptoms', e.target.value)}
            placeholder="Subjective complaints, clinical course, physical findings..."
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0, flex: 1, display: 'flex', flexDirection: 'column' }}>
          <label>Progress Notes *</label>
          <textarea
            className="form-textarea"
            rows={5}
            style={{ flex: 1, minHeight: 220 }}
            value={progressNotes}
            disabled={readOnly}
            onChange={(e) => onProgressNotesChange && onProgressNotesChange(e.target.value)}
            placeholder="SOAP notes, response to medications, round assessment..."
          />
        </div>
      </div>

      {/* RIGHT COLUMN: DOCTORS ORDER */}
      <div style={{ ...cardStyle, minWidth: 0 }}>
        <div style={headerStyle}>Doctors Order</div>

        {isInitialAdmission && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'flex-end', marginBottom: '0.75rem' }}>
            <div style={{ flex: '1 1 180px', minWidth: 0 }}>
              <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginBottom: '0.2rem' }}>
                Please Admit to (Service)
              </label>
              <input
                type="text"
                className="form-input"
                value={data.admit_to_service}
                disabled={readOnly}
                onChange={(e) => updateField('admit_to_service', e.target.value)}
                placeholder="e.g. Internal Medicine / Pediatrics / OB-GYN"
              />
            </div>
            <label style={checkboxLabelStyle(data.secure_consent, readOnly, '#10b981')}>
              <input
                type="checkbox"
                checked={data.secure_consent}
                disabled={readOnly}
                onChange={(e) => updateField('secure_consent', e.target.checked)}
              />
              <span>Secure Consent</span>
            </label>
          </div>
        )}

        {/* Diet */}
        <div style={{ marginBottom: '0.75rem' }}>
          <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginBottom: '0.35rem' }}>
            Diet
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.45rem' }}>
            {['NPO', 'Soft Diet', 'DAT (for age)', 'Others'].map((opt) => (
              <label key={opt} style={checkboxLabelStyle(data.diet_type === opt, readOnly)}>
                <input
                  type="radio"
                  name="doctor_order_diet"
                  checked={data.diet_type === opt}
                  disabled={readOnly}
                  onChange={() => updateField('diet_type', opt)}
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
          {data.diet_type === 'NPO' && (
            <input
              type="text"
              className="form-input"
              value={data.npo_hours}
              disabled={readOnly}
              onChange={(e) => updateField('npo_hours', e.target.value)}
              placeholder="NPO for ___ hrs / until..."
            />
          )}
          {data.diet_type === 'Others' && (
            <input
              type="text"
              className="form-input"
              value={data.diet_others}
              disabled={readOnly}
              onChange={(e) => updateField('diet_others', e.target.value)}
              placeholder="Specify therapeutic diet (e.g. Low salt, Low fat, Diabetic diet)..."
            />
          )}
        </div>

        {/* Monitoring Frequencies */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.65rem', marginBottom: '0.75rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginBottom: '0.2rem' }}>
              Vital Signs q__
            </label>
            <input
              type="text"
              className="form-input"
              value={data.vs_frequency}
              disabled={readOnly}
              onChange={(e) => updateField('vs_frequency', e.target.value)}
              placeholder="e.g. q4h / q1h / shift"
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginBottom: '0.2rem' }}>
              I &amp; O q__
            </label>
            <input
              type="text"
              className="form-input"
              value={data.io_frequency}
              disabled={readOnly}
              onChange={(e) => updateField('io_frequency', e.target.value)}
              placeholder="e.g. q shift / q8h"
            />
          </div>
        </div>

        {/* IVF */}
        <div style={{
          padding: '0.65rem',
          borderRadius: '10px',
          background: 'var(--admin-card-bg)',
          border: '1px solid var(--admin-card-border)',
          marginBottom: '0.75rem',
        }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--admin-text-muted)', marginBottom: '0.4rem' }}>
            IVF (Intravenous Fluids)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem', marginBottom: '0.5rem' }}>
            {IVF_OPTIONS.map((fluid) => {
              const checked = data.ivf_fluids.includes(fluid);
              return (
                <label key={fluid} style={checkboxLabelStyle(checked, readOnly)}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={readOnly}
                    onChange={() => toggleArrayItem('ivf_fluids', fluid)}
                  />
                  <span>{fluid}</span>
                </label>
              );
            })}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 130px), 1fr))', gap: '0.5rem', marginBottom: '0.45rem' }}>
            <input
              type="text"
              className="form-input"
              value={data.ivf_rate}
              disabled={readOnly}
              onChange={(e) => updateField('ivf_rate', e.target.value)}
              placeholder="Rate / volume (e.g. 1L x 8 hrs or 30)"
            />
            <select
              className="form-select"
              value={data.ivf_unit}
              disabled={readOnly}
              onChange={(e) => updateField('ivf_unit', e.target.value)}
            >
              <option value="ugtts/min">ugtts/min</option>
              <option value="gtts/min">gtts/min</option>
              <option value="cc/hr">cc/hr</option>
            </select>
          </div>
          <input
            type="text"
            className="form-input"
            value={data.ivf_others}
            disabled={readOnly}
            onChange={(e) => updateField('ivf_others', e.target.value)}
            placeholder="Other IVF / additives..."
          />
        </div>

        {/* Diagnostics */}
        <div style={{
          padding: '0.65rem',
          borderRadius: '10px',
          background: 'var(--admin-card-bg)',
          border: '1px solid var(--admin-card-border)',
          marginBottom: '0.75rem',
        }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--admin-text-muted)', marginBottom: '0.4rem' }}>
            Diagnostics
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem', marginBottom: '0.45rem' }}>
            {DIAGNOSTIC_OPTIONS.map((diag) => {
              const checked = data.diagnostics.includes(diag);
              return (
                <label key={diag} style={checkboxLabelStyle(checked, readOnly)}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={readOnly}
                    onChange={() => toggleArrayItem('diagnostics', diag)}
                  />
                  <span>{diag}</span>
                </label>
              );
            })}
          </div>
          <input
            type="text"
            className="form-input"
            value={data.diagnostics_others}
            disabled={readOnly}
            onChange={(e) => updateField('diagnostics_others', e.target.value)}
            placeholder="Specify other labs / imaging / UTZ / CT..."
          />
        </div>

        {/* Medicines / ANST & Additional Orders */}
        <div className="form-group">
          <label>Medicines / ANST &amp; Standing Orders Note</label>
          <textarea
            className="form-textarea"
            rows={2}
            value={data.medicines_anst_notes}
            disabled={readOnly}
            onChange={(e) => updateField('medicines_anst_notes', e.target.value)}
            placeholder="Skin test (ANST) instructions, PRN directives, nursing care orders... (Use Meds button below for e-prescriptions)"
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label>Treatment Plan / Additional Directives</label>
          <textarea
            className="form-textarea"
            rows={2}
            value={treatmentPlan}
            disabled={readOnly}
            onChange={(e) => onTreatmentPlanChange && onTreatmentPlanChange(e.target.value)}
            placeholder="Overall management plan, referrals, special precautions..."
          />
        </div>
      </div>
    </div>
  );
}
