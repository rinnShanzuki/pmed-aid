/**
 * Local ICD-10 Diagnosis & PhilHealth RVS/RVU Procedure Catalog
 * with typo-tolerant fuzzy matching and NLM Clinical Tables API fallback.
 */

export const ICD10_DIAGNOSIS_CATALOG = [
  // Cardiovascular
  { code: 'I10', label: 'Essential (primary) hypertension', keywords: ['hypertension', 'htn', 'high blood pressure', 'hbp', 'elevated blood pressure'] },
  { code: 'I16.9', label: 'Hypertensive crisis, unspecified', keywords: ['hypertensive crisis', 'hypertensive urgency', 'hypertensive emergency'] },
  { code: 'I20.0', label: 'Unstable angina / Acute coronary syndrome', keywords: ['unstable angina', 'acute coronary syndrome', 'acs'] },
  { code: 'I21.9', label: 'Acute myocardial infarction, unspecified', keywords: ['myocardial infarction', 'heart attack', 'ami', 'stemi', 'nstemi'] },
  { code: 'I50.9', label: 'Heart failure, unspecified', keywords: ['heart failure', 'congestive heart failure', 'chf', 'hf'] },
  { code: 'I48.91', label: 'Atrial fibrillation, unspecified', keywords: ['atrial fibrillation', 'afib', 'a-fib'] },
  { code: 'I64', label: 'Stroke / Cerebrovascular accident', keywords: ['stroke', 'cerebrovascular accident', 'cva', 'cvd'] },

  // Respiratory
  { code: 'J18.9', label: 'Pneumonia, unspecified organism (CAP)', keywords: ['pneumonia', 'community acquired pneumonia', 'cap', 'cap-mr', 'cap-hr', 'cap-lr'] },
  { code: 'J18.0', label: 'Bronchopneumonia, unspecified organism', keywords: ['bronchopneumonia', 'pcn'] },
  { code: 'J20.9', label: 'Acute bronchitis, unspecified', keywords: ['acute bronchitis', 'bronchitis'] },
  { code: 'J44.1', label: 'COPD with acute exacerbation', keywords: ['copd', 'chronic obstructive pulmonary disease', 'copd exacerbation'] },
  { code: 'J45.9', label: 'Bronchial asthma, unspecified', keywords: ['asthma', 'bronchial asthma', 'ba', 'baia'] },
  { code: 'J06.9', label: 'Acute upper respiratory infection', keywords: ['urti', 'upper respiratory tract infection', 'acute upper respiratory infection'] },
  { code: 'J02.9', label: 'Acute pharyngitis, unspecified', keywords: ['pharyngitis', 'acute pharyngitis', 'sore throat'] },
  { code: 'J03.9', label: 'Acute tonsillitis, unspecified', keywords: ['tonsillitis', 'acute tonsillitis', 'acute tonsillopharyngitis', 'atp'] },
  { code: 'J90', label: 'Pleural effusion', keywords: ['pleural effusion'] },
  { code: 'A15.0', label: 'Pulmonary tuberculosis (PTB)', keywords: ['pulmonary tuberculosis', 'ptb', 'tuberculosis', 'koch'] },

  // Infectious & Tropical
  { code: 'A97.9', label: 'Dengue fever, unspecified', keywords: ['dengue', 'dengue fever', 'df'] },
  { code: 'A97.1', label: 'Dengue with warning signs', keywords: ['dengue with warning signs', 'dhf'] },
  { code: 'A09.9', label: 'Acute gastroenteritis (AGE)', keywords: ['acute gastroenteritis', 'gastroenteritis', 'age', 'diarrhea', 'amoebiasis'] },
  { code: 'A01.0', label: 'Typhoid fever', keywords: ['typhoid', 'typhoid fever', 'enteric fever'] },
  { code: 'A27.9', label: 'Leptospirosis, unspecified', keywords: ['leptospirosis', 'weil'] },
  { code: 'A41.9', label: 'Sepsis, unspecified organism', keywords: ['sepsis', 'septicemia', 'septic shock'] },
  { code: 'N39.0', label: 'Urinary tract infection (UTI)', keywords: ['urinary tract infection', 'uti', 'pyelonephritis', 'cystitis'] },
  { code: 'L03.9', label: 'Cellulitis, unspecified', keywords: ['cellulitis', 'soft tissue infection'] },
  { code: 'L02.9', label: 'Cutaneous abscess, furuncle and carbuncle', keywords: ['abscess', 'carbuncle', 'furuncle'] },
  { code: 'U07.1', label: 'COVID-19', keywords: ['covid', 'covid-19', 'sars-cov-2'] },

  // GI / Hepatobiliary / Renal
  { code: 'K29.7', label: 'Gastritis, unspecified', keywords: ['gastritis', 'acute gastritis', 'dyspepsia', 'acid peptic disease', 'apd'] },
  { code: 'K27.9', label: 'Peptic ulcer, unspecified', keywords: ['peptic ulcer', 'pud', 'gastric ulcer', 'duodenal ulcer'] },
  { code: 'K21.9', label: 'Gastro-esophageal reflux disease (GERD)', keywords: ['gerd', 'acid reflux'] },
  { code: 'K35.8', label: 'Acute appendicitis', keywords: ['appendicitis', 'acute appendicitis'] },
  { code: 'K81.0', label: 'Acute cholecystitis', keywords: ['cholecystitis', 'acute cholecystitis'] },
  { code: 'K80.2', label: 'Calculus of gallbladder (Cholelithiasis)', keywords: ['cholelithiasis', 'gallstones', 'gallbladder stone'] },
  { code: 'K56.6', label: 'Intestinal obstruction', keywords: ['intestinal obstruction', 'bowel obstruction', 'ileus'] },
  { code: 'K40.9', label: 'Inguinal hernia', keywords: ['inguinal hernia', 'hernia'] },
  { code: 'N17.9', label: 'Acute kidney injury (AKI)', keywords: ['acute kidney injury', 'aki', 'acute renal failure', 'arf'] },
  { code: 'N18.9', label: 'Chronic kidney disease (CKD)', keywords: ['chronic kidney disease', 'ckd', 'chronic renal failure', 'crf', 'esrd'] },
  { code: 'N20.0', label: 'Calculus of kidney (Nephrolithiasis)', keywords: ['nephrolithiasis', 'urolithiasis', 'kidney stone', 'renal stone'] },

  // Endocrine / Metabolic / Hematologic
  { code: 'E11.9', label: 'Type 2 diabetes mellitus without complications', keywords: ['diabetes', 'diabetes mellitus', 'type 2 diabetes', 'dm', 't2dm', 'dm2'] },
  { code: 'E11.1', label: 'Type 2 diabetes mellitus with ketoacidosis', keywords: ['diabetic ketoacidosis', 'dka'] },
  { code: 'E86.0', label: 'Dehydration / Volume depletion', keywords: ['dehydration', 'hypovolemia', 'hypovolemic'] },
  { code: 'E87.6', label: 'Hypokalemia', keywords: ['hypokalemia', 'low potassium'] },
  { code: 'E87.1', label: 'Hyponatremia', keywords: ['hyponatremia', 'low sodium'] },
  { code: 'D64.9', label: 'Anemia, unspecified', keywords: ['anemia', 'anaemia'] },
  { code: 'D50.9', label: 'Iron deficiency anemia, unspecified', keywords: ['iron deficiency anemia', 'ida'] },

  // Neuro / Trauma / OB-GYN / General
  { code: 'R56.0', label: 'Febrile convulsions / seizure', keywords: ['febrile seizure', 'febrile convulsion', 'fc'] },
  { code: 'G40.9', label: 'Epilepsy / Seizure disorder', keywords: ['seizure', 'epilepsy', 'convulsion'] },
  { code: 'S06.0', label: 'Concussion / Head injury', keywords: ['head injury', 'concussion', 'tbi', 'mild head injury'] },
  { code: 'T14.2', label: 'Fracture of unspecified body region', keywords: ['fracture', 'closed fracture', 'open fracture'] },
  { code: 'O80', label: 'Single spontaneous delivery (NSD)', keywords: ['normal spontaneous delivery', 'nsd', 'spontaneous delivery'] },
  { code: 'O82', label: 'Single delivery by cesarean section', keywords: ['cesarean', 'caesarean', 'cs', 'ltcs'] },
  { code: 'O14.9', label: 'Pre-eclampsia, unspecified', keywords: ['preeclampsia', 'pre-eclampsia', 'gestational hypertension', 'pih'] },
  { code: 'O20.0', label: 'Threatened abortion', keywords: ['threatened abortion', 'spontaneous abortion', 'miscarriage'] },
  { code: 'R50.9', label: 'Fever, unspecified', keywords: ['fever', 'pyrexia', 'systemic viral illness', 'svi', 'viral syndrome'] },
];

export const RVS_PROCEDURE_CATALOG = [
  { code: 'RVS 44950', label: 'Appendectomy', keywords: ['appendectomy'] },
  { code: 'RVS 59514', label: 'Cesarean delivery only', keywords: ['cesarean section', 'caesarean section', 'c-section', 'ltcs', 'cs'] },
  { code: 'RVS 59409', label: 'Normal spontaneous vaginal delivery', keywords: ['normal spontaneous delivery', 'nsd', 'vaginal delivery'] },
  { code: 'RVS 47600', label: 'Cholecystectomy', keywords: ['cholecystectomy', 'lap chole'] },
  { code: 'RVS 10060', label: 'Incision and drainage of abscess', keywords: ['incision and drainage', 'i&d', 'drainage of abscess'] },
  { code: 'RVS 11042', label: 'Wound debridement', keywords: ['debridement', 'wound debridement'] },
  { code: 'RVS 49505', label: 'Inguinal hernia repair (Herniorrhaphy)', keywords: ['herniorrhaphy', 'hernia repair', 'hernioplasty'] },
  { code: 'RVS 58120', label: 'Dilation and curettage (D&C)', keywords: ['curettage', 'd&c', 'raspa'] },
  { code: 'RVS 54150', label: 'Circumcision', keywords: ['circumcision', 'tuli'] },
];

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s&-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function scoreMatch(queryNorm, entry) {
  if (!queryNorm) return 0;
  const queryWords = queryNorm.split(' ').filter(Boolean);
  let bestScore = 0;

  for (const kw of entry.keywords) {
    const kwNorm = normalizeText(kw);
    if (!kwNorm) continue;

    if (queryNorm === kwNorm) return 100;
    // Exact word/phrase boundary match inside query — longer phrases score higher
    if (queryNorm.includes(kwNorm) && (kwNorm.length >= 4 || queryWords.includes(kwNorm))) {
      bestScore = Math.max(bestScore, Math.min(99, 85 + kwNorm.length * 0.5));
      continue;
    }

    // Typo tolerance against multi-word or single-word keywords
    if (kwNorm.length >= 5) {
      if (!kwNorm.includes(' ')) {
        for (const w of queryWords) {
          if (w.length < 4) continue;
          const dist = levenshtein(w, kwNorm);
          const maxAllowed = kwNorm.length >= 8 ? 2 : 1;
          if (dist <= maxAllowed) {
            bestScore = Math.max(bestScore, 80 - dist * 10);
          }
        }
      } else if (Math.abs(queryNorm.length - kwNorm.length) <= 3) {
        const dist = levenshtein(queryNorm, kwNorm);
        if (dist <= 2) {
          bestScore = Math.max(bestScore, 82 - dist * 10);
        }
      }
    }
  }

  return bestScore;
}

function findBestCatalogMatch(rawText, catalog) {
  const norm = normalizeText(rawText);
  if (!norm || norm === 'none' || norm === 'n/a' || norm === 'nil') return null;

  let bestEntry = null;
  let bestScore = 0;
  for (const entry of catalog) {
    const s = scoreMatch(norm, entry);
    if (s > bestScore) {
      bestScore = s;
      bestEntry = entry;
    }
  }
  return bestScore >= 70 ? { ...bestEntry, score: bestScore } : null;
}

/**
 * Automatically suggests an ICD-10 and/or RVS/RVU code string from diagnosis + procedure text.
 */
export function suggestIcdRvuCode(diagnosisText, procedureText) {
  const diagMatch = findBestCatalogMatch(diagnosisText, ICD10_DIAGNOSIS_CATALOG);
  const procMatch = findBestCatalogMatch(procedureText, RVS_PROCEDURE_CATALOG);

  if (diagMatch && procMatch) {
    return {
      code: `${diagMatch.code} / ${procMatch.code}`,
      description: `${diagMatch.label} + ${procMatch.label}`,
      source: 'local',
    };
  }
  if (diagMatch) {
    return { code: diagMatch.code, description: diagMatch.label, source: 'local' };
  }
  if (procMatch) {
    return { code: procMatch.code, description: procMatch.label, source: 'local' };
  }
  return null;
}

/**
 * Searches both local ICD-10 diagnosis and RVS procedure entries for dropdown autocomplete.
 */
export function searchLocalIcdRvu(query) {
  const q = normalizeText(query);
  const combined = [
    ...ICD10_DIAGNOSIS_CATALOG.map((item) => ({ ...item, type: 'ICD-10' })),
    ...RVS_PROCEDURE_CATALOG.map((item) => ({ ...item, type: 'RVS' })),
  ];
  if (!q) return combined.slice(0, 10);

  return combined
    .map((item) => {
      const codeMatch = item.code.toLowerCase().includes(q) ? 95 : 0;
      const labelMatch = item.label.toLowerCase().includes(q) ? 88 : 0;
      const kwScore = scoreMatch(q, item);
      return { ...item, _score: Math.max(codeMatch, labelMatch, kwScore) };
    })
    .filter((item) => item._score > 0)
    .sort((a, b) => b._score - a._score)
    .slice(0, 10);
}

/**
 * Queries NLM Clinical Tables ICD-10-CM API (CORS-enabled, no key required).
 * Returns [] gracefully if offline or unavailable.
 */
export async function fetchNlmIcdSuggestions(query, signal) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];
  try {
    const url = `https://clinicaltables.nlm.nih.gov/api/icd10cm/v3/search?sf=code,name&terms=${encodeURIComponent(q)}&maxList=8`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const json = await res.json();
    const pairs = Array.isArray(json?.[3]) ? json[3] : [];
    return pairs
      .filter((pair) => Array.isArray(pair) && pair[0] && pair[1])
      .map(([code, label]) => ({ code, label, type: 'ICD-10-CM' }));
  } catch {
    return [];
  }
}
