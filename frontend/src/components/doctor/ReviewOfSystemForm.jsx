import React from 'react';

export const ROS_SYSTEMS = [
  {
    key: 'general',
    label: 'GENERAL',
    options: ['Weakness', 'Weight Change', 'Fever', 'Fatigue', 'Sweats', 'Anorexia', 'Insomnia'],
  },
  {
    key: 'skin',
    label: 'SKIN',
    options: ['Itchiness', 'Color Change', 'Rash', 'Hair', 'Pigmentation', 'Nails', 'Mole', 'Photosensitivity', 'Vasomotor Change'],
  },
  {
    key: 'eye',
    label: 'EYE',
    options: ['Visual Dysfunction', 'Pains', 'Redness', 'Scotomata', 'Itchiness', 'Lacrimation'],
  },
  {
    key: 'ear',
    label: 'EAR',
    options: ['Deafness', 'Tinnitus', 'Discharge'],
  },
  {
    key: 'nose',
    label: 'NOSE',
    options: ['Epistaxis', 'Discharge', 'Smell', 'Obstruction', 'Sinusitis', 'Post-nasal Drip'],
  },
  {
    key: 'mouth',
    label: 'MOUTH',
    options: ['Sores', 'Tongue Abnormalities', 'Bleeding', 'Fissures', 'Dental caries', 'Gums'],
  },
  {
    key: 'throat',
    label: 'THROAT',
    options: ['Soreness', 'Tonsillitis'],
  },
  {
    key: 'neck',
    label: 'NECK',
    options: ['Sensation of lump in the throat', 'Adenopathy', 'Masses', 'Stiffness', 'Limitation of motion'],
  },
  {
    key: 'breast',
    label: 'BREAST',
    options: ['Masses', 'Trauma', 'Discharge'],
  },
  {
    key: 'pulmonary',
    label: 'PULMONARY',
    options: ['Dyspnea', 'Sputum production', 'Hemoptysis', 'Wheezing', 'Back pain', 'Shortness of breath', 'Cough', 'Chest wall abnormality'],
  },
  {
    key: 'cardiac',
    label: 'CARDIAC',
    options: ['Chest pain', 'Easy fatigability', 'Dyspnea', 'Orthopnea', 'Palpitation', 'Syncope', 'Edema', 'Hypertension'],
  },
  {
    key: 'vascular',
    label: 'VASCULAR',
    options: ['Phlebitis', 'Varicosities', 'Claudication'],
  },
  {
    key: 'gastro_intestinal',
    label: 'GASTRO-INTESTINAL',
    options: [
      'Nausea', 'Vomiting', 'Retching', 'Belching', 'Hematemesis', 'Melena',
      'Distension', 'Hematochezia', 'Dysphagia', 'Indigestion', 'Food Intolerance',
      'Anal lesions', 'Diarrhea', 'Flatulence abdominal pain', 'Constipation',
    ],
  },
  {
    key: 'genito_urinary',
    label: 'GENITO-URINARY',
    options: [
      'Urgency', 'Urinary frequency', 'Hematuria', 'Hesitancy dysuria',
      'Urine stream flow', 'Nocturia', 'Perineal pain', 'Urethral discharge',
      'Stones', 'Genital lesions', 'Testicular Masses', 'Impotence',
      'Vaginal discharge', 'Abnormality flank pain', 'Abnormal bleeding',
    ],
  },
  {
    key: 'musculoskeletal',
    label: 'MUSCULOSKELETAL',
    options: ['Pain', 'Swelling', 'Trauma', 'Joint stiffness', 'Muscle pain', 'Cramps', 'Weakness', 'Wasting', 'Abnormal Posture'],
  },
  {
    key: 'endocrine',
    label: 'ENDOCRINE',
    options: ['Heat-cold intolerance', 'Thyroid problems', 'Breast-voice change', 'Neck Surgery', 'Diabetic indicators', 'Irradiation'],
  },
  {
    key: 'hematopoietic',
    label: 'HEMATOPOIETIC',
    options: ['Anemia', 'Adenopathy', 'Abnormal bleeding', 'Bruising'],
  },
  {
    key: 'neurologic',
    label: 'NEUROLOGIC',
    options: ['Headache', 'Seizure', 'Sensory Aversion', 'Motor dysfunction', 'Speech disturbance', 'Mental Changes', 'Head trauma'],
  },
  {
    key: 'psychiatric',
    label: 'PSYCHIATRIC',
    options: ['Anxiety', 'Depression', 'Illusion', 'Delusion', 'Hallucination', 'Paranoia', 'Interpersonal Relationship Difficulties'],
  },
];

export function createEmptyReviewOfSystem(initial = {}) {
  const existing = initial && typeof initial === 'object' ? initial : {};
  const result = {};
  ROS_SYSTEMS.forEach((sys) => {
    const s = existing[sys.key] || {};
    result[sys.key] = {
      symptoms: Array.isArray(s.symptoms) ? s.symptoms : [],
      others: s.others || '',
    };
  });
  return result;
}

const checkboxLabelStyle = (checked, readOnly) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.4rem',
  padding: '0.32rem 0.58rem',
  borderRadius: '8px',
  border: `1px solid ${checked ? '#10b981' : 'var(--admin-card-border)'}`,
  background: checked ? 'rgba(16, 185, 129, 0.14)' : 'var(--admin-card-bg)',
  color: 'var(--admin-text)',
  fontSize: '0.8rem',
  cursor: readOnly ? 'default' : 'pointer',
  userSelect: 'none',
});

export default function ReviewOfSystemForm({ value, onChange, readOnly = false }) {
  const data = createEmptyReviewOfSystem(value);

  const totalChecked = ROS_SYSTEMS.reduce(
    (acc, sys) => acc + (data[sys.key]?.symptoms?.length || 0),
    0
  );

  const toggleOption = (sysKey, opt) => {
    if (readOnly || !onChange) return;
    const current = data[sysKey] || { symptoms: [], others: '' };
    const exists = current.symptoms.includes(opt);
    const nextSymptoms = exists
      ? current.symptoms.filter((item) => item !== opt)
      : [...current.symptoms, opt];
    onChange({
      ...data,
      [sysKey]: { ...current, symptoms: nextSymptoms },
    });
  };

  const updateOthers = (sysKey, text) => {
    if (readOnly || !onChange) return;
    const current = data[sysKey] || { symptoms: [], others: '' };
    onChange({
      ...data,
      [sysKey]: { ...current, others: text },
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0.65rem 0.9rem',
        borderRadius: '10px',
        background: 'var(--search-box-bg)',
        border: '1px solid var(--admin-card-border)',
      }}>
        <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--admin-text)' }}>
          Review of System (19 Organ Systems)
        </span>
        <span style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)' }}>
          {totalChecked} positive finding{totalChecked === 1 ? '' : 's'} checked
        </span>
      </div>

      {ROS_SYSTEMS.map((sys) => {
        const sysState = data[sys.key] || { symptoms: [], others: '' };
        return (
          <div
            key={sys.key}
            style={{
              padding: '0.8rem 0.95rem',
              borderRadius: '10px',
              background: 'var(--search-box-bg)',
              border: '1px solid var(--admin-card-border)',
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.5rem',
            }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.03em', color: 'var(--admin-text)' }}>
                {sys.label}
              </span>
              {sysState.symptoms.length > 0 && (
                <span style={{ fontSize: '0.74rem', color: '#10b981', fontWeight: 600 }}>
                  {sysState.symptoms.length} checked
                </span>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
              {sys.options.map((opt) => {
                const checked = sysState.symptoms.includes(opt);
                return (
                  <label key={opt} style={checkboxLabelStyle(checked, readOnly)}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={readOnly}
                      onChange={() => toggleOption(sys.key, opt)}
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
                onChange={(e) => updateOthers(sys.key, e.target.value)}
                placeholder={`Other ${sys.label.toLowerCase()} symptoms...`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
