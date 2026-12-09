import React from 'react';

export const PERTINENT_SIGNS_SYMPTOMS = [
  'Altered Mental Sensorium',
  'Abdominal cramp/pain',
  'Anorexia',
  'Bleeding Gums',
  'Body Weakness',
  'Blurring of Vision',
  'Chest Pain/Discomfort',
  'Constipation',
  'Cough',
  'Diarrhea',
  'Dizziness',
  'Dysphagia',
  'Dyspnea',
  'Dysuria',
  'Epistaxis',
  'Fever',
  'Frequency of Urination',
  'Headache',
  'Hematemesis',
  'Hematuria',
  'Hemoptysis',
  'Irritability',
  'Jaundice',
  'Lower Extremity Edema',
  'Myalgia',
  'Orthopnea',
  'Pain',
  'Palpitations',
  'Seizure',
  'Skin Rashes',
  'Stool, blood/black tarry/mucoid',
  'Sweating',
  'Urgency',
  'Vomiting',
  'Weight loss',
  'Others',
];

export const PE_SYSTEMS = [
  {
    key: 'heent',
    label: 'HEENT',
    options: [
      'Essentially Normal',
      'Abnormal Pupillary Reaction',
      'Cervical Lymphadenopathy',
      'Dry Mucous Membrane',
      'Icteric Sclerae',
      'Pale Conjunctivae',
      'Sunken Eyeballs',
      'Sunken Fontanelle',
    ],
  },
  {
    key: 'chest_lungs',
    label: 'CHEST/LUNGS',
    options: [
      'Essentially Normal',
      'Asymmetrical Chest Expansion',
      'Decreased Breath Sound',
      'Wheezes',
      'Lump/s over breast',
      'Rales/Crackles/Rhonchi',
      'Intercostal rib/Clavicular Retraction',
    ],
  },
  {
    key: 'cvs',
    label: 'CVS',
    options: [
      'Essentially Normal',
      'Displaced Apex Beat',
      'Heaves and/or Thrills',
      'Pericardial Bulge',
      'Irregular Rhythm',
      'Muffled Heart Sounds',
      'Murmur',
    ],
  },
  {
    key: 'abdomen',
    label: 'ABDOMEN',
    options: [
      'Essentially Normal',
      'Abdominal Rigidity',
      'Abdomen Tenderness',
      'Hyperactive Bowel Sounds',
      'Palpable Mass(es)',
      'Tympanitic/Dull Abdomen',
      'Uterine Contraction',
    ],
  },
  {
    key: 'gu_ie',
    label: 'GU (IE)',
    options: [
      'Essentially Normal',
      'Blood Stained in Exam Finger',
      'Cervical Dilatation',
      'Presence of Abdominal Discharge',
    ],
  },
  {
    key: 'skin_extremities',
    label: 'SKIN/EXTREMITIES',
    options: [
      'Essentially Normal',
      'Clubbing',
      'Cold Clammy Skin',
      'Cyanosis/Mottled Skin',
      'Edema/Swelling',
      'Decreased Mobility',
      'Pale Nail Beds',
      'Poor Skin Turgor',
      'Rashes/Petechial',
      'Weak Pulse',
    ],
  },
  {
    key: 'neuro_exam',
    label: 'NEURO-EXAM',
    options: [
      'Essentially Normal',
      'Abnormal Gait',
      'Abnormal Position Sense',
      'Abnormal/Decreased Sensation',
      'Abnormal Reflex(es)',
      'Poor/Altered memory',
      'Poor muscle tone/strength',
      'Poor Coordination',
    ],
  },
];

export function createEmptyHistoryPhysicalExam(initial = {}) {
  const existing = initial && typeof initial === 'object' ? initial : {};
  const pe = existing.pe_systems && typeof existing.pe_systems === 'object' ? existing.pe_systems : {};
  const peSystemsInit = {};
  PE_SYSTEMS.forEach((sys) => {
    const s = pe[sys.key] || {};
    peSystemsInit[sys.key] = {
      findings: Array.isArray(s.findings) ? s.findings : [],
      others: s.others || '',
    };
  });

  return {
    history_present_illness: existing.history_present_illness || '',
    past_medical_history: existing.past_medical_history || '',
    family_history: existing.family_history || '',
    social_personal_history: existing.social_personal_history || '',
    smoker: Boolean(existing.smoker),
    smoker_details: existing.smoker_details || '',
    alcoholic: Boolean(existing.alcoholic),
    alcoholic_details: existing.alcoholic_details || '',
    pertinent_symptoms: Array.isArray(existing.pertinent_symptoms) ? existing.pertinent_symptoms : [],
    pain_site: existing.pain_site || '',
    other_symptom: existing.other_symptom || '',
    general_survey: existing.general_survey || '',
    sensorium_status: existing.sensorium_status || 'Awake and Alert',
    altered_sensorium_notes: existing.altered_sensorium_notes || '',
    pe_systems: peSystemsInit,
  };
}

const cardStyle = {
  background: 'var(--search-box-bg)',
  border: '1px solid var(--admin-card-border)',
  borderRadius: '12px',
  padding: '1rem 1.15rem',
  marginBottom: '1rem',
};

const subHeaderStyle = {
  fontSize: '0.8rem',
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: 'var(--admin-text-muted)',
  marginBottom: '0.65rem',
};

const checkboxLabelStyle = (checked, readOnly) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.45rem',
  padding: '0.35rem 0.6rem',
  borderRadius: '8px',
  border: `1px solid ${checked ? '#3b82f6' : 'var(--admin-card-border)'}`,
  background: checked ? 'rgba(59, 130, 246, 0.14)' : 'var(--admin-card-bg)',
  color: 'var(--admin-text)',
  fontSize: '0.82rem',
  cursor: readOnly ? 'default' : 'pointer',
  userSelect: 'none',
});

export default function HistoryPhysicalExamForm({
  value,
  onChange,
  chiefComplaint,
  onChiefComplaintChange,
  vitals,
  onVitalsChange,
  readOnly = false,
}) {
  const data = createEmptyHistoryPhysicalExam(value);

  const updateField = (field, nextVal) => {
    if (readOnly || !onChange) return;
    onChange({ ...data, [field]: nextVal });
  };

  const toggleSymptom = (symptom) => {
    if (readOnly || !onChange) return;
    const exists = data.pertinent_symptoms.includes(symptom);
    const next = exists
      ? data.pertinent_symptoms.filter((item) => item !== symptom)
      : [...data.pertinent_symptoms, symptom];
    onChange({ ...data, pertinent_symptoms: next });
  };

  const togglePeFinding = (sysKey, option) => {
    if (readOnly || !onChange) return;
    const current = data.pe_systems[sysKey] || { findings: [], others: '' };
    const exists = current.findings.includes(option);
    const nextFindings = exists
      ? current.findings.filter((item) => item !== option)
      : [...current.findings, option];
    onChange({
      ...data,
      pe_systems: {
        ...data.pe_systems,
        [sysKey]: { ...current, findings: nextFindings },
      },
    });
  };

  const updatePeOthers = (sysKey, text) => {
    if (readOnly || !onChange) return;
    const current = data.pe_systems[sysKey] || { findings: [], others: '' };
    onChange({
      ...data,
      pe_systems: {
        ...data.pe_systems,
        [sysKey]: { ...current, others: text },
      },
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
      {/* Chief Complaint & History */}
      <div style={cardStyle}>
        <div style={subHeaderStyle}>History &amp; Chief Complaint</div>

        {typeof chiefComplaint === 'string' && (
          <div className="form-group">
            <label>Chief Complaint</label>
            <input
              type="text"
              className="form-input"
              value={chiefComplaint}
              disabled={readOnly}
              onChange={(e) => onChiefComplaintChange && onChiefComplaintChange(e.target.value)}
              placeholder="Primary reason for admission..."
            />
          </div>
        )}

        <div className="form-group">
          <label>History of Present Illness (HPI)</label>
          <textarea
            className="form-textarea"
            rows={3}
            value={data.history_present_illness}
            disabled={readOnly}
            onChange={(e) => updateField('history_present_illness', e.target.value)}
            placeholder="Onset, duration, severity, progression, prior medications..."
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Pertinent Past Medical History</label>
            <textarea
              className="form-textarea"
              rows={2}
              value={data.past_medical_history}
              disabled={readOnly}
              onChange={(e) => updateField('past_medical_history', e.target.value)}
              placeholder="Comorbidities, prior hospitalizations, surgeries, allergies..."
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Pertinent Family History</label>
            <textarea
              className="form-textarea"
              rows={2}
              value={data.family_history}
              disabled={readOnly}
              onChange={(e) => updateField('family_history', e.target.value)}
              placeholder="Hypertension, diabetes, cancer, asthma, hereditary illness..."
            />
          </div>
        </div>

        <div style={{ marginTop: '0.85rem' }}>
          <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 500 }}>
            Social &amp; Personal History
          </label>
          <input
            type="text"
            className="form-input"
            style={{ marginBottom: '0.6rem' }}
            value={data.social_personal_history}
            disabled={readOnly}
            onChange={(e) => updateField('social_personal_history', e.target.value)}
            placeholder="Occupation, lifestyle, living conditions, diet..."
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label style={checkboxLabelStyle(data.smoker, readOnly)}>
                <input
                  type="checkbox"
                  checked={data.smoker}
                  disabled={readOnly}
                  onChange={(e) => updateField('smoker', e.target.checked)}
                />
                <span>Smoker</span>
              </label>
              <input
                type="text"
                className="form-input"
                value={data.smoker_details}
                disabled={readOnly || !data.smoker}
                onChange={(e) => updateField('smoker_details', e.target.value)}
                placeholder="Pack-years / frequency"
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label style={checkboxLabelStyle(data.alcoholic, readOnly)}>
                <input
                  type="checkbox"
                  checked={data.alcoholic}
                  disabled={readOnly}
                  onChange={(e) => updateField('alcoholic', e.target.checked)}
                />
                <span>Alcoholic</span>
              </label>
              <input
                type="text"
                className="form-input"
                value={data.alcoholic_details}
                disabled={readOnly || !data.alcoholic}
                onChange={(e) => updateField('alcoholic_details', e.target.value)}
                placeholder="Frequency / amount"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Pertinent Signs and Symptoms on Admission */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
          <div style={{ ...subHeaderStyle, marginBottom: 0 }}>Pertinent Signs and Symptoms on Admission</div>
          <span style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)' }}>
            {data.pertinent_symptoms.length} selected
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))', gap: '0.45rem' }}>
          {PERTINENT_SIGNS_SYMPTOMS.map((symptom) => {
            const checked = data.pertinent_symptoms.includes(symptom);
            return (
              <label key={symptom} style={checkboxLabelStyle(checked, readOnly)}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={readOnly}
                  onChange={() => toggleSymptom(symptom)}
                />
                <span>{symptom}</span>
              </label>
            );
          })}
        </div>

        {(data.pertinent_symptoms.includes('Pain') || data.pertinent_symptoms.includes('Others') || data.pain_site || data.other_symptom) && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', marginTop: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--admin-text-muted)', marginBottom: '0.25rem' }}>
                Pain (site)
              </label>
              <input
                type="text"
                className="form-input"
                value={data.pain_site}
                disabled={readOnly}
                onChange={(e) => updateField('pain_site', e.target.value)}
                placeholder="Specify pain location..."
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--admin-text-muted)', marginBottom: '0.25rem' }}>
                Other Signs/Symptoms
              </label>
              <input
                type="text"
                className="form-input"
                value={data.other_symptom}
                disabled={readOnly}
                onChange={(e) => updateField('other_symptom', e.target.value)}
                placeholder="Specify other symptoms..."
              />
            </div>
          </div>
        )}
      </div>

      {/* Physical Examination on Admission */}
      <div style={cardStyle}>
        <div style={subHeaderStyle}>Physical Examination on Admission</div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', marginBottom: '0.85rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>General Survey</label>
            <input
              type="text"
              className="form-input"
              value={data.general_survey}
              disabled={readOnly}
              onChange={(e) => updateField('general_survey', e.target.value)}
              placeholder="e.g. Conscious, coherent, not in cardiorespiratory distress"
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Sensorium</label>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {['Awake and Alert', 'Altered Sensorium'].map((opt) => (
                <label key={opt} style={checkboxLabelStyle(data.sensorium_status === opt, readOnly)}>
                  <input
                    type="radio"
                    name="hp_sensorium_status"
                    checked={data.sensorium_status === opt}
                    disabled={readOnly}
                    onChange={() => updateField('sensorium_status', opt)}
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>
          </div>

          {data.sensorium_status === 'Altered Sensorium' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Altered Sensorium Details / GCS</label>
              <input
                type="text"
                className="form-input"
                value={data.altered_sensorium_notes}
                disabled={readOnly}
                onChange={(e) => updateField('altered_sensorium_notes', e.target.value)}
                placeholder="e.g. Drowsy, GCS 13 (E3V4M6)"
              />
            </div>
          )}
        </div>

        {vitals && onVitalsChange && (
          <div style={{
            padding: '0.75rem',
            borderRadius: '10px',
            background: 'var(--admin-card-bg)',
            border: '1px solid var(--admin-card-border)',
            marginBottom: '0.9rem',
          }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--admin-text-muted)', marginBottom: '0.5rem' }}>
              Vital Signs on Admission
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.6rem' }}>
              {[
                { key: 'bp', label: 'BP (mmHg)', placeholder: '120/80' },
                { key: 'hr', label: 'HR (bpm)', placeholder: '80' },
                { key: 'rr', label: 'RR (/min)', placeholder: '20' },
                { key: 'temp', label: 'Temp (°C)', placeholder: '36.5' },
                { key: 'wt', label: 'Weight (kg)', placeholder: '65' },
              ].map((field) => (
                <div key={field.key} style={{ minWidth: 0 }}>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--admin-text-muted)', marginBottom: '0.2rem' }}>
                    {field.label}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={vitals[field.key] || ''}
                    disabled={readOnly}
                    onChange={(e) => {
                      const next = { ...vitals, [field.key]: e.target.value };
                      if (field.key === 'hr') next.pr = e.target.value;
                      onVitalsChange(next);
                    }}
                    placeholder={field.placeholder}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {PE_SYSTEMS.map((sys) => {
            const sysState = data.pe_systems[sys.key] || { findings: [], others: '' };
            return (
              <div
                key={sys.key}
                style={{
                  padding: '0.75rem',
                  borderRadius: '10px',
                  background: 'var(--admin-card-bg)',
                  border: '1px solid var(--admin-card-border)',
                }}
              >
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--admin-text)', marginBottom: '0.45rem' }}>
                  {sys.label}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                  {sys.options.map((opt) => {
                    const checked = sysState.findings.includes(opt);
                    return (
                      <label key={opt} style={checkboxLabelStyle(checked, readOnly)}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={readOnly}
                          onChange={() => togglePeFinding(sys.key, opt)}
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)', minWidth: '52px' }}>Others:</span>
                  <input
                    type="text"
                    className="form-input"
                    value={sysState.others}
                    disabled={readOnly}
                    onChange={(e) => updatePeOthers(sys.key, e.target.value)}
                    placeholder={`Additional ${sys.label} findings...`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
