export interface IcdEntry {
  code: string;
  label: string;
  keywords: string[];
}

export const ICD10_DIAGNOSIS_CATALOG: IcdEntry[] = [
  { code: 'I10', label: 'Essential (primary) hypertension', keywords: ['hypertension', 'htn', 'high blood pressure'] },
  { code: 'I16.9', label: 'Hypertensive crisis, unspecified', keywords: ['hypertensive crisis', 'hypertensive urgency'] },
  { code: 'I21.9', label: 'Acute myocardial infarction, unspecified', keywords: ['myocardial infarction', 'heart attack', 'ami'] },
  { code: 'I50.9', label: 'Heart failure, unspecified', keywords: ['heart failure', 'chf'] },
  { code: 'J18.9', label: 'Pneumonia, unspecified organism (CAP)', keywords: ['pneumonia', 'cap'] },
  { code: 'J44.1', label: 'COPD with acute exacerbation', keywords: ['copd'] },
  { code: 'J45.9', label: 'Bronchial asthma, unspecified', keywords: ['asthma'] },
  { code: 'J06.9', label: 'Acute upper respiratory infection', keywords: ['urti', 'upper respiratory'] },
  { code: 'A97.9', label: 'Dengue fever, unspecified', keywords: ['dengue'] },
  { code: 'A09.9', label: 'Acute gastroenteritis (AGE)', keywords: ['gastroenteritis', 'age', 'diarrhea'] },
  { code: 'N39.0', label: 'Urinary tract infection (UTI)', keywords: ['uti', 'urinary tract infection'] },
  { code: 'K29.7', label: 'Gastritis, unspecified', keywords: ['gastritis', 'dyspepsia'] },
  { code: 'K35.8', label: 'Acute appendicitis', keywords: ['appendicitis'] },
  { code: 'K81.0', label: 'Acute cholecystitis', keywords: ['cholecystitis'] },
  { code: 'E11.9', label: 'Type 2 diabetes mellitus', keywords: ['diabetes', 'dm', 't2dm'] },
  { code: 'R50.9', label: 'Fever, unspecified', keywords: ['fever', 'pyrexia'] },
];

export function matchIcdCode(diagnosisText: string): IcdEntry | null {
  const q = (diagnosisText || '').toLowerCase().trim();
  if (!q) return null;
  for (const item of ICD10_DIAGNOSIS_CATALOG) {
    if (item.code.toLowerCase() === q) return item;
    if (item.label.toLowerCase().includes(q)) return item;
    if (item.keywords.some((k) => q.includes(k))) return item;
  }
  return null;
}
