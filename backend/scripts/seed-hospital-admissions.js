require('dotenv').config();
const {
  sequelize,
  User,
  Patient,
  Room,
  Bed,
  Admission,
  Consultation,
  Prescription,
  PrescriptionItem,
  MedicationSchedule,
  MedicationLog,
  NursingActivity,
  QrCode,
  AuditLog
} = require('../src/models');
const { generateSchedulesForItems } = require('../src/utils/scheduleGenerator');

const ADMISSION_DATA = [
  {
    name: 'Andrea Gail Martizano',
    hospitalNo: '000000000019282',
    hospitalCode: '26813',
    roomNumber: 'Maternity-CRIB-1',
    roomType: 'ward',
    service: 'OBSTETRICS',
    age: 0,
    sex: 'female',
    homeAddress: 'KM5 MALITBOG BONGABONG ORIENTAL MINDORO',
    dob: '2026-11-14',
    pob: 'BONGABONG, ORIENTAL MINDORO',
    civilStatus: 'single',
    religion: 'Roman Catholic',
    nationality: 'Filipino',
    categoryOfPatient: 'Charity / Service',
    admissionDate: '2026-11-14 15:15:00',
    dischargeDate: '2026-11-15 16:21:00',
    daysInHospital: 1,
    admittingClerk: 'RAYMOND MOSQUERA LUHA',
    admittingDiagnosis: 'LIVE NEWBORN BABY GIRL DELIVERED VIA NSD',
    finalDiagnosis: 'LIVE NEWBORN BABY GIRL DELIVERED VIA NSD',
    icdCode: 'Z38.0',
    disposition: 'Discharged',
    result: 'Recovered',
    nurseId: 50, // Rodaiola Alinio
    meds: [
      { name: 'Phytomenadione (Vitamin K1)', dosage: '1 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '1 day', route: 'im', instructions: 'Single dose right vastus lateralis' },
      { name: 'Hepatitis B Pediatric Vaccine', dosage: '0.5 ml', unit: 'ml', freq: 1, freqUnit: 'daily', duration: '1 day', route: 'im', instructions: 'Single dose anterolateral thigh' },
      { name: 'Erythromycin Eye Ointment', dosage: '0.5 %', unit: '%', freq: 1, freqUnit: 'daily', duration: '1 day', route: 'topical', instructions: 'Apply once to both eyes' }
    ]
  },
  {
    name: 'Pia Gaw-ayan Lagin',
    hospitalNo: '000000000019183',
    hospitalCode: '26813',
    roomNumber: 'Pedia-Bed-5',
    roomType: 'ward',
    service: 'PEDIATRICS',
    age: 0,
    sex: 'female',
    homeAddress: 'BULWANG HAGAN BONGABONG ORIENTAL MINDORO',
    dob: '2026-01-09',
    pob: 'BONGABONG',
    civilStatus: 'single',
    religion: 'Roman Catholic',
    nationality: 'Filipino',
    categoryOfPatient: 'PhilHealth',
    admissionDate: '2026-11-10 14:00:00',
    dischargeDate: '2026-11-13 15:26:00',
    daysInHospital: 3,
    admittingClerk: 'RAYMOND MOSQUERA LUHA',
    admittingDiagnosis: 'PNEUMONIA',
    finalDiagnosis: 'COMMUNITY-ACQUIRED PNEUMONIA-MODERATE RISK',
    icdCode: 'J18.9',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 49, // Marianne Dueñas
    meds: [
      { name: 'Ampicillin', dosage: '250 mg', unit: 'mg', freq: 4, freqUnit: 'daily', duration: '3 days', route: 'iv', instructions: 'Slow IV injection q6h', interval_hours: '6' },
      { name: 'Paracetamol Drops', dosage: '100 mg', unit: 'mg', freq: 4, freqUnit: 'daily', duration: '3 days', route: 'oral', instructions: 'PO q4h PRN for temp >= 37.8C', interval_hours: '6' },
      { name: 'Salbutamol Nebulizing Solution', dosage: '1 neb', unit: 'neb', freq: 3, freqUnit: 'daily', duration: '3 days', route: 'inhalation', instructions: 'Inhalation via nebulizer q8h', interval_hours: '8' }
    ]
  },
  {
    name: 'Aljun Said Baid',
    hospitalNo: '000000000013366',
    hospitalCode: '26813',
    roomNumber: 'Mangyan-Bed-7',
    roomType: 'ward',
    service: 'PEDIATRICS',
    age: 2,
    sex: 'male',
    homeAddress: 'KUGUNAN BATO BANSUD ORIENTAL MINDORO',
    dob: '2024-04-12',
    pob: 'PINAMALAYAN, ORIENTAL MINDORO',
    civilStatus: 'single',
    religion: 'Roman Catholic',
    nationality: 'Filipino',
    categoryOfPatient: 'PhilHealth',
    admissionDate: '2026-11-08 16:39:00',
    dischargeDate: '2026-11-13 14:10:00',
    daysInHospital: 5,
    admittingClerk: 'MARIA JANICA GRADO',
    admittingDiagnosis: 'UPPER RESPIRATORY TRACT INFECTION',
    finalDiagnosis: 'ACUTE UPPER RESPIRATORY INFECTION',
    icdCode: 'J06.9',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 48, // Mary Kris Lolong
    meds: [
      { name: 'Co-Amoxiclav Suspension', dosage: '156 mg', unit: 'mg', freq: 3, freqUnit: 'daily', duration: '5 days', route: 'oral', instructions: '5ml PO q8h after feeding', interval_hours: '8' },
      { name: 'Paracetamol Syrup', dosage: '120 mg', unit: 'mg', freq: 4, freqUnit: 'daily', duration: '5 days', route: 'oral', instructions: '5ml PO q4h PRN for fever', interval_hours: '6' },
      { name: 'Cetirizine Syrup', dosage: '2.5 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '5 days', route: 'oral', instructions: '2.5ml PO at bedtime', interval_hours: '24' }
    ]
  },
  {
    name: 'Dwyn Delas Alas Fortus',
    hospitalNo: '000000000019229',
    hospitalCode: '26813',
    roomNumber: 'Female-Bed-5',
    roomType: 'ward',
    service: 'MEDICAL',
    age: 20,
    sex: 'female',
    homeAddress: 'SITIO FISHERIES LABASAN BONGABONG ORIENTAL MINDORO',
    dob: '2006-05-07',
    pob: 'PINAMALAYAN',
    civilStatus: 'single',
    religion: 'Baptist',
    nationality: 'Filipino',
    categoryOfPatient: 'PhilHealth',
    admissionDate: '2026-11-12 22:25:00',
    dischargeDate: '2026-11-14 11:36:00',
    daysInHospital: 2,
    admittingClerk: 'RAYMOND MOSQUERA LUHA',
    admittingDiagnosis: 'TO CONSIDER SPECIFIC VIRAL INFECTION R/O DENGUE FEVER WITH WARNING SIGNS',
    finalDiagnosis: 'DENGUE FEVER WITHOUT WARNING SIGN',
    icdCode: 'A90',
    disposition: 'HAMA/DAMA',
    result: 'Unimproved',
    nurseId: 47, // Zarah Macatangay
    meds: [
      { name: 'Lactated Ringer Solution 1L', dosage: '1000 ml', unit: 'ml', freq: 2, freqUnit: 'daily', duration: '2 days', route: 'iv', instructions: 'IVF at 120ml/hr strict I&O', interval_hours: '12' },
      { name: 'Paracetamol', dosage: '500 mg', unit: 'mg', freq: 4, freqUnit: 'daily', duration: '2 days', route: 'oral', instructions: '1 tablet PO q4h PRN temp >= 38C', interval_hours: '6' },
      { name: 'Oral Rehydration Salts', dosage: '1 sachet', unit: 'sachet', freq: 3, freqUnit: 'daily', duration: '2 days', route: 'oral', instructions: 'Dissolve in 200ml water and sip', interval_hours: '8' }
    ]
  },
  {
    name: 'Violeta Garcia Caliboso',
    hospitalNo: '000000000003921',
    hospitalCode: '26813',
    roomNumber: 'Female-Bed-11',
    roomType: 'ward',
    service: 'MEDICAL',
    age: 77,
    sex: 'female',
    homeAddress: 'KUMANAN POBLACION BANSUD ORIENTAL MINDORO',
    dob: '1948-12-18',
    pob: 'BANSUD, OR. MDO.',
    civilStatus: 'widowed',
    religion: 'Iglesia ni Cristo',
    nationality: 'Filipino',
    categoryOfPatient: 'Senior Citizen',
    admissionDate: '2026-11-09 22:42:00',
    dischargeDate: '2026-11-13 10:53:00',
    daysInHospital: 4,
    admittingClerk: 'RAYMOND MOSQUERA LUHA',
    admittingDiagnosis: 'ACUTE GASTROENTERITIS; PNEUMONIA',
    finalDiagnosis: 'ACUTE GASTRITIS; ACUTE BRONCHITIS',
    icdCode: 'K29.1 J20.9',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 46, // Koline R. Japon
    meds: [
      { name: 'Omeprazole', dosage: '40 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '4 days', route: 'iv', instructions: 'IV push every morning', interval_hours: '24' },
      { name: 'Azithromycin', dosage: '500 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '4 days', route: 'oral', instructions: '1 tablet PO OD after lunch', interval_hours: '24' },
      { name: 'Acetylcysteine', dosage: '600 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '4 days', route: 'oral', instructions: 'Dissolve in water OD', interval_hours: '24' }
    ]
  },
  {
    name: 'Ivan Taytay Famini',
    hospitalNo: '000000000019131',
    hospitalCode: '26813',
    roomNumber: 'Male-Bed-9',
    roomType: 'ward',
    service: 'MEDICAL',
    age: 47,
    sex: 'male',
    homeAddress: 'ALEJANDRIA LABASAN BONGABONG ORIENTAL MINDORO',
    dob: '1979-05-16',
    pob: 'ROXAS',
    civilStatus: 'single',
    religion: 'Roman Catholic',
    nationality: 'Filipino',
    categoryOfPatient: 'Pay / Private',
    admissionDate: '2026-11-11 18:57:00',
    dischargeDate: '2026-11-13 13:48:00',
    daysInHospital: 2,
    admittingClerk: 'RAYMOND MOSQUERA LUHA',
    admittingDiagnosis: 'HYPERTENSION; ACUTE GASTRITIS',
    finalDiagnosis: 'ESSENTIAL HYPERTENSION; ACUTE GASTRITIS; ACUTE BRONCHITIS',
    icdCode: 'I10.9 K29.1 J20.9',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 42, // Thessa B. Anyayahan
    meds: [
      { name: 'Amlodipine', dosage: '10 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '2 days', route: 'oral', instructions: '1 tablet PO OD 8:00 AM', interval_hours: '24' },
      { name: 'Losartan', dosage: '50 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '2 days', route: 'oral', instructions: '1 tablet PO OD 8:00 AM', interval_hours: '24' },
      { name: 'Omeprazole', dosage: '40 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '2 days', route: 'iv', instructions: 'Slow IV push OD', interval_hours: '24' }
    ]
  },
  {
    name: 'Juviel Yaan Agaw',
    hospitalNo: '000000000016064',
    hospitalCode: '26813',
    roomNumber: 'Mangyan-Bed-1',
    roomType: 'ward',
    service: 'PEDIATRICS',
    age: 5,
    sex: 'male',
    homeAddress: 'ALYANON LISAP BONGABONG ORIENTAL MINDORO',
    dob: '2020-11-25',
    pob: 'BONGABONG, ORIENTAL MINDORO',
    civilStatus: 'single',
    religion: 'Baptist',
    nationality: 'Filipino',
    categoryOfPatient: 'PhilHealth',
    admissionDate: '2026-11-09 16:14:00',
    dischargeDate: '2026-11-13 14:30:00',
    daysInHospital: 4,
    admittingClerk: 'RAYMOND MOSQUERA LUHA',
    admittingDiagnosis: 'TO CONSIDER INTESTINAL PARASITISM',
    finalDiagnosis: 'ELECTROLYTE IMBALANCE; MULTIPLE INTESTINAL PARASITISM',
    icdCode: 'E87.8 B82.9',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 45, // Trina Clerieza H. Gutierrez
    meds: [
      { name: 'Albendazole Suspension', dosage: '400 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '1 day', route: 'oral', instructions: 'Single dose PO after meals', interval_hours: '24' },
      { name: 'D5 0.3 NaCl IVF', dosage: '500 ml', unit: 'ml', freq: 2, freqUnit: 'daily', duration: '4 days', route: 'iv', instructions: 'IVF with 10mEq KCl at 60ml/hr', interval_hours: '12' },
      { name: 'Zinc Sulfate Syrup', dosage: '20 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '4 days', route: 'oral', instructions: '5ml PO OD', interval_hours: '24' }
    ]
  },
  {
    name: 'Almay Dawsig Luod',
    hospitalNo: '000000000007327',
    hospitalCode: '26813',
    roomNumber: 'Mangyan-Bed-12',
    roomType: 'ward',
    service: 'MEDICAL',
    age: 29,
    sex: 'female',
    homeAddress: 'Balangkawan, Lisap, Bongabong',
    dob: '1997-10-01',
    pob: 'Lisap',
    civilStatus: 'married',
    religion: 'Born Again',
    nationality: 'Filipino',
    categoryOfPatient: 'PhilHealth',
    admissionDate: '2026-11-08 14:40:00',
    dischargeDate: '2026-11-13 15:50:00',
    daysInHospital: 5,
    admittingClerk: 'Maria Janica Grado',
    admittingDiagnosis: 'T/C Pneumonia',
    finalDiagnosis: 'Pulmonary Tuberculosis, Pneumonia',
    icdCode: 'A16.2 J18.9',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 44, // Grace Mae Halina
    meds: [
      { name: 'Ceftriaxone', dosage: '1 g', unit: 'g', freq: 2, freqUnit: 'daily', duration: '5 days', route: 'iv', instructions: '1g IV q12h ANST (-)', interval_hours: '12' },
      { name: 'Fixed-Dose Combination Anti-TB (Quad)', dosage: '3 tabs', unit: 'tab', freq: 1, freqUnit: 'daily', duration: '5 days', route: 'oral', instructions: '3 tabs PO OD 30 mins before breakfast', interval_hours: '24' },
      { name: 'Paracetamol', dosage: '500 mg', unit: 'mg', freq: 4, freqUnit: 'daily', duration: '5 days', route: 'oral', instructions: '1 tab PO q4h PRN temp >= 38C', interval_hours: '6' }
    ]
  },
  {
    name: 'Wanito Gaay Man-ro',
    hospitalNo: '000000000019169',
    hospitalCode: '26813',
    roomNumber: 'Mangyan-Bed-8',
    roomType: 'ward',
    service: 'PEDIATRICS',
    age: 1,
    sex: 'male',
    homeAddress: 'Panluan, Hagan, Bongabong',
    dob: '2025-10-06',
    pob: 'Bongabong',
    civilStatus: 'single',
    religion: 'Roman Catholic',
    nationality: 'Filipino',
    categoryOfPatient: 'PhilHealth',
    nextOfKin: 'Arnel Man-ro',
    relationship: 'Father',
    emergencyContactAddress: 'Panluan, Hagan, Bongabong',
    admissionDate: '2026-11-09 15:45:00',
    dischargeDate: '2026-11-13 14:46:00',
    daysInHospital: 4,
    admittingClerk: 'Raymond Mosquera Luha',
    admittingDiagnosis: 'Acute Gastroenteritis with Moderate Dehydration',
    finalDiagnosis: 'Acute Gastroenteritis with Moderate Dehydration; Hypokalemia',
    icdCode: 'A09.9 E86.1 E87.6',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 43, // Joseph L. Gubaton
    meds: [
      { name: 'D5 0.3 NaCl IVF', dosage: '500 ml', unit: 'ml', freq: 2, freqUnit: 'daily', duration: '4 days', route: 'iv', instructions: 'IVF with 10mEq KCl at 40ml/hr', interval_hours: '12' },
      { name: 'Zinc Sulfate Drops', dosage: '10 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '4 days', route: 'oral', instructions: '1ml PO OD', interval_hours: '24' },
      { name: 'Oral Rehydration Salts', dosage: '1 sachet', unit: 'sachet', freq: 3, freqUnit: 'daily', duration: '4 days', route: 'oral', instructions: 'Dissolve in water, feed as tolerated', interval_hours: '8' },
      { name: 'Paracetamol Drops', dosage: '100 mg', unit: 'mg', freq: 4, freqUnit: 'daily', duration: '4 days', route: 'oral', instructions: '1ml PO q4h PRN for fever', interval_hours: '6' }
    ]
  },
  {
    name: 'Joel Soguilon Evora',
    hospitalNo: '000000000019185',
    hospitalCode: '26813',
    roomNumber: 'Philhealth-Bed-1',
    roomType: 'semi_private',
    service: 'MEDICAL',
    age: 43,
    sex: 'male',
    homeAddress: 'Libtuan, Sigange, Bongabong',
    dob: '1983-03-21',
    pob: 'Bongabong',
    civilStatus: 'married',
    religion: 'Roman Catholic',
    nationality: 'Filipino',
    categoryOfPatient: 'PhilHealth',
    admissionDate: '2026-11-10 13:00:00',
    dischargeDate: '2026-11-15 15:28:00',
    daysInHospital: 5,
    admittingClerk: 'Mary Jane Salagubang LuceNada',
    admittingDiagnosis: 'CEREBROVASCULAR DISEASE; INFARCT VS BLEED',
    finalDiagnosis: 'ESSENTIAL HYPERTENSION, INFARCTION',
    icdCode: 'I10.9',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 40, // Nikki Dale N. Alba
    meds: [
      { name: 'Citicoline', dosage: '1000 mg', unit: 'mg', freq: 2, freqUnit: 'daily', duration: '5 days', route: 'iv', instructions: '1g IV q12h slow IV push', interval_hours: '12' },
      { name: 'Amlodipine', dosage: '10 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '5 days', route: 'oral', instructions: '1 tab PO OD 8:00 AM', interval_hours: '24' },
      { name: 'Atorvastatin', dosage: '40 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '5 days', route: 'oral', instructions: '1 tab PO at bedtime', interval_hours: '24' },
      { name: 'Aspirin', dosage: '80 mg', unit: 'mg', freq: 1, freqUnit: 'daily', duration: '5 days', route: 'oral', instructions: '1 tab PO OD after lunch', interval_hours: '24' }
    ]
  },
  {
    name: 'Baybay Komkom Agaw',
    hospitalNo: '000000000019189',
    hospitalCode: '26813',
    roomNumber: 'Mangyan-Bed-11',
    roomType: 'ward',
    service: 'MEDICAL',
    age: 27,
    sex: 'male',
    homeAddress: 'Alyanon, Lisap, Bongabong',
    dob: '1999-08-25',
    pob: 'Bongabong',
    civilStatus: 'single',
    religion: 'Baptist',
    nationality: 'Filipino',
    categoryOfPatient: 'PhilHealth',
    admissionDate: '2026-11-10 21:40:00',
    dischargeDate: '2026-11-13 11:59:00',
    daysInHospital: 3,
    admittingClerk: 'Raymond Mosquera Luha',
    admittingDiagnosis: 'ACUTE BRONCHITIS; TO CONSIDER URINARY TRACT INFECTION',
    finalDiagnosis: 'URINARY TRACT INFECTION, SITE NOT SPECIFIED; ELECTROLYTE IMBALANCE',
    icdCode: 'N39.0 E87.8',
    disposition: 'Discharged',
    result: 'Improved',
    nurseId: 41, // Herbert D. Tiongco
    meds: [
      { name: 'Ciprofloxacin', dosage: '500 mg', unit: 'mg', freq: 2, freqUnit: 'daily', duration: '3 days', route: 'oral', instructions: '1 tablet PO BID with full glass of water', interval_hours: '12' },
      { name: 'D5 LRS 1L IVF', dosage: '1000 ml', unit: 'ml', freq: 2, freqUnit: 'daily', duration: '3 days', route: 'iv', instructions: 'IVF at 120ml/hr', interval_hours: '12' },
      { name: 'Potassium Chloride (Kalium)', dosage: '750 mg', unit: 'mg', freq: 2, freqUnit: 'daily', duration: '3 days', route: 'oral', instructions: '1 tab PO BID after meals', interval_hours: '12' },
      { name: 'Paracetamol', dosage: '500 mg', unit: 'mg', freq: 4, freqUnit: 'daily', duration: '3 days', route: 'oral', instructions: '1 tab PO q4h PRN for fever', interval_hours: '6' }
    ]
  }
];

const DEFAULT_NEXT_OF_KIN = [
  { name: 'Marisol Martizano', rel: 'Mother' },
  { name: 'Rodel Lagin', rel: 'Father' },
  { name: 'Saira Baid', rel: 'Mother' },
  { name: 'Elena Fortus', rel: 'Mother' },
  { name: 'Danilo Caliboso', rel: 'Son' },
  { name: 'Lorna Famini', rel: 'Sister' },
  { name: 'Mina Agaw', rel: 'Mother' },
  { name: 'Rico Luod', rel: 'Husband' },
  null,
  { name: 'Marites Evora', rel: 'Wife' },
  { name: 'Lito Agaw', rel: 'Father' },
];

const ATTENDING_DOCTOR_IDS = [52, 51, 53, 54]; // Gonzales, Sulit, Sonio, Tesnado
const CHARGE_NURSE_ID = 34; // Salvador R. Lusaya Jr.
const NURSE_ATTENDANT_ID = 35; // Andrea Amor Ureta

function resolveRurWardAndBed(data, rurRooms, bedsByRoomId, counters) {
  const srcRoom = String(data.roomNumber || '').toLowerCase();
  const findRoom = (num) => rurRooms.find((r) => r.room_number.toLowerCase() === num.toLowerCase());

  let targetRoom = null;
  if (srcRoom.includes('mangyan')) {
    targetRoom = findRoom('Mangyan Ward');
  } else if (srcRoom.includes('philhealth')) {
    targetRoom = findRoom('PhilHealth Ward');
  } else if (srcRoom.includes('pedia') || srcRoom.includes('maternity-crib')) {
    targetRoom = findRoom('Pedia Ward');
  } else if (String(data.admittingDiagnosis || '').toLowerCase().includes('tuberculosis')) {
    targetRoom = findRoom('Isolation Room');
  } else if (data.sex === 'female') {
    counters.f = (counters.f || 0) + 1;
    targetRoom = counters.f % 2 === 1 ? findRoom('Female Ward 1') : findRoom('Female Ward 2');
  } else {
    counters.m = (counters.m || 0) + 1;
    targetRoom = counters.m % 2 === 1 ? findRoom('Male Ward 1') : findRoom('Male Ward 2');
  }

  if (!targetRoom) targetRoom = rurRooms[0];
  const roomBeds = bedsByRoomId.get(targetRoom.id) || [];
  let chosenBed = null;
  if (roomBeds.length > 0) {
    const key = `bed_${targetRoom.id}`;
    const idx = (counters[key] || 0) % roomBeds.length;
    counters[key] = idx + 1;
    chosenBed = roomBeds[idx];
  }
  return { room: targetRoom, bed: chosenBed };
}

function buildClinicalProfile(data) {
  const text = `${data.admittingDiagnosis} ${data.finalDiagnosis}`.toLowerCase();
  const isNewborn = text.includes('newborn');
  const isResp = text.includes('pneumonia') || text.includes('respiratory') || text.includes('bronchitis') || text.includes('tuberculosis');
  const isGi = text.includes('gastroenteritis') || text.includes('gastritis') || text.includes('parasitism') || text.includes('dehydration');
  const isCvaOrHtn = text.includes('hypertension') || text.includes('cerebrovascular') || text.includes('infarct');
  const isDengue = text.includes('dengue');

  const vitals = isNewborn
    ? { bp: '70/45', hr: '138', pr: '138', rr: '42', temp: '36.7', wt: '3.1', ht: '50', o2_sat: '99' }
    : data.age <= 5
      ? { bp: '90/60', hr: '116', pr: '116', rr: '28', temp: '38.2', wt: String(10 + data.age * 2), ht: String(68 + data.age * 10), o2_sat: '97' }
      : isCvaOrHtn
        ? { bp: '160/100', hr: '88', pr: '88', rr: '20', temp: '36.8', wt: '66', ht: '165', o2_sat: '97' }
        : { bp: '110/70', hr: '86', pr: '86', rr: '20', temp: isResp || isDengue ? '38.4' : '37.1', wt: '56', ht: '160', o2_sat: isResp ? '96' : '98' };

  const ivMeds = data.meds.filter((m) => m.route === 'iv');
  const sideDrip = ivMeds.length > 0 ? `${ivMeds[0].name} ${ivMeds[0].dosage} (${ivMeds[0].instructions})` : 'None';
  const contraptionItems = [];
  if (isCvaOrHtn && text.includes('cerebrovascular')) contraptionItems.push('O2', 'Foley Cath', 'Pulse Ox');
  else if (isResp) contraptionItems.push('Pulse Ox');
  else contraptionItems.push('None');

  const contraptions = {
    items: contraptionItems,
    o2_lpm: contraptionItems.includes('O2') ? '2' : '',
    others: '',
  };

  const dietType = isNewborn
    ? 'Breastfeeding on demand'
    : isCvaOrHtn
      ? 'Low Salt, Low Fat'
      : isGi
        ? 'BRAT / Soft Diet'
        : 'Diet as Tolerated (DAT)';

  const diagnostics = isNewborn
    ? ['Newborn Screening', 'Blood Type']
    : isDengue
      ? ['CBC w/ Platelet', 'Dengue NS1 / IgM/IgG', 'Urinalysis']
      : isResp
        ? ['CBC w/ Platelet', 'Chest X-Ray (PA/AP)', 'Urinalysis']
        : isCvaOrHtn
          ? ['CBC w/ Platelet', 'Lipid Profile / FBS / Crea', '12-Lead ECG']
          : ['CBC w/ Platelet', 'Stool Exam / Fecalysis', 'Urinalysis'];

  const pertinentSymptoms = [];
  if (isResp || isDengue || isGi) pertinentSymptoms.push('Fever');
  if (isResp) pertinentSymptoms.push('Cough', 'Dyspnea');
  if (isGi) pertinentSymptoms.push('Abdominal Pain', 'Diarrhea', 'Vomiting');
  if (isCvaOrHtn) pertinentSymptoms.push('Headache', 'Dizziness');
  if (pertinentSymptoms.length === 0) pertinentSymptoms.push('None');

  const historyPhysicalExam = {
    general_survey: data.result === 'Unimproved' ? 'Weak, febrile, conscious' : 'Awake, alert, coherent, not in cardiorespiratory distress',
    sensorium_status: 'Awake and Alert',
    history_present_illness: isNewborn
      ? 'Delivered live term female via Normal Spontaneous Delivery with good cry and activity; admitted for routine newborn care and prophylaxis.'
      : `Patient presented with ${pertinentSymptoms.join(', ').toLowerCase()} prior to admission; evaluated at ER for ${data.admittingDiagnosis} and advised inpatient management.`,
    past_medical_history: isCvaOrHtn ? 'Known hypertensive on irregular maintenance' : 'No known drug allergies; no prior surgeries',
    family_history: isCvaOrHtn ? 'Hypertension on maternal side' : 'Unremarkable',
    social_personal_history: data.age < 15 ? 'Lives with parents/guardian' : 'Non-reactive social history',
    smoker: false,
    smoker_details: '',
    alcoholic: false,
    alcoholic_details: '',
    pertinent_symptoms: pertinentSymptoms,
    pain_site: isGi ? 'Epigastric / Abdominal' : '',
    other_symptom: '',
    altered_sensorium_notes: '',
    pe_systems: {
      heent: { findings: ['Anicteric sclerae, pink palpebral conjunctiva'], others: '' },
      chest_lungs: { findings: [isResp ? 'Mild crackles / wheezes on auscultation' : 'Symmetrical chest expansion, clear breath sounds'], others: '' },
      cvs: { findings: ['Adynamic precordium, normal rate regular rhythm, no murmurs'], others: '' },
      abdomen: { findings: [isGi ? 'Soft, mild epigastric/abdominal tenderness, normoactive bowel sounds' : 'Flat, soft, non-tender'], others: '' },
      gu_ie: { findings: ['Grossly normal external genitalia / deferred'], others: '' },
      skin_extremities: { findings: [isDengue ? 'Warm skin, good capillary refill < 2 sec' : 'No cyanosis, no bipedal edema'], others: '' },
      neuro_exam: { findings: [text.includes('cerebrovascular') ? 'Mild hemiparesis, GCS 15' : 'Intact cranial nerves, GCS 15'], others: '' },
    },
  };

  const reviewOfSystem = {
    general: { symptoms: pertinentSymptoms.includes('Fever') ? ['Fever'] : [], others: '' },
    skin: { symptoms: isDengue ? ['Flushing / Petechiae check'] : [], others: '' },
    eye: { symptoms: [], others: '' },
    ear: { symptoms: [], others: '' },
    nose: { symptoms: isResp ? ['Nasal congestion'] : [], others: '' },
    mouth: { symptoms: [], others: '' },
    throat: { symptoms: isResp ? ['Sore throat'] : [], others: '' },
    neck: { symptoms: [], others: '' },
    breast: { symptoms: [], others: '' },
    pulmonary: { symptoms: isResp ? ['Cough'] : [], others: '' },
    cardiac: { symptoms: isCvaOrHtn ? ['Palpitations'] : [], others: '' },
    vascular: { symptoms: [], others: '' },
    gastro_intestinal: { symptoms: isGi ? ['Abdominal pain', 'Loose stools'] : [], others: '' },
    genito_urinary: { symptoms: text.includes('urinary') ? ['Dysuria'] : [], others: '' },
    musculoskeletal: { symptoms: isDengue ? ['Myalgia / Body ache'] : [], others: '' },
    neurologic: { symptoms: isCvaOrHtn ? ['Headache', 'Dizziness'] : [], others: '' },
    endocrine: { symptoms: [], others: '' },
    hematopoietic: { symptoms: [], others: '' },
    psychiatric: { symptoms: [], others: '' },
  };

  const admLocal = new Date(data.admissionDate);
  const doctorOrders = {
    note_date: data.admissionDate.slice(0, 10),
    note_time: data.admissionDate.slice(11, 16),
    admit_to_service: data.service,
    secure_consent: true,
    diet_type: dietType,
    diet_others: '',
    ivf_fluids: ivMeds.filter((m) => m.name.toLowerCase().includes('ivf') || m.name.toLowerCase().includes('ringer')).map((m) => m.name),
    ivf_rate: ivMeds.some((m) => m.instructions.includes('ml/hr')) ? '100' : '',
    ivf_unit: 'ml/hr',
    npo_hours: '',
    vs_frequency: 'q4h',
    io_frequency: 'q8h',
    diagnostics,
    diagnostics_others: '',
    medicines_anst_notes: ivMeds.some((m) => m.instructions.includes('ANST')) ? 'Skin test (-), infuse as ordered' : 'Administer ordered medications on schedule',
    signs_symptoms: pertinentSymptoms.join(', '),
    order_other_notes: `Admitted under ${data.service}; continue bedside monitoring.`,
    adm_iso: admLocal.toISOString(),
  };

  const takeHomeMeds = [];
  if (data.disposition === 'Discharged' && !isNewborn) {
    const oralMeds = data.meds.filter((m) => m.route === 'oral');
    for (const m of oralMeds.slice(0, 2)) {
      takeHomeMeds.push({
        ...m,
        duration: '7 days',
        instructions: m.instructions || 'Take as prescribed after meals',
      });
    }
    if (takeHomeMeds.length === 0) {
      takeHomeMeds.push({
        name: 'Paracetamol',
        dosage: data.age <= 12 ? '250 mg/5mL' : '500 mg',
        unit: 'mg',
        freq: 3,
        freqUnit: 'daily',
        duration: '5 days',
        route: 'oral',
        instructions: 'Take every 8 hours as needed for fever or discomfort',
        interval_hours: '8',
      });
    }
  }

  return {
    vitals,
    sideDrip,
    contraptions,
    specialEndorsement: `Strict ${dietType}; VS ${doctorOrders.vs_frequency}; ${ivMeds.length ? `Monitor ${sideDrip}` : 'Oral meds & hydration'}.`,
    dietType,
    historyPhysicalExam,
    reviewOfSystem,
    doctorOrders,
    takeHomeMeds,
    surgicalProcedure: isNewborn ? 'Normal Spontaneous Delivery Newborn Care' : 'None',
    followUpInstructions: `Continue home medications as instructed. Return immediately if fever, dyspnea, or warning signs recur. Follow-up at RUR OPD after 7 days.`,
  };
}

async function seedHospitalAdmissions() {
  try {
    console.log('🔄 Connecting to database...');
    await sequelize.authenticate();

    const infoDeskUser = (await User.findOne({ where: { role: 'info_desk' } })) || { id: 3, first_name: 'Info Desk', last_name: 'Staff' };
    const doctorList = await User.findAll({ where: { id: ATTENDING_DOCTOR_IDS } });
    const fallbackDoctor = doctorList[0] || (await User.findOne({ where: { role: 'doctor' } }));

    const allRooms = await Room.findAll({ include: [{ model: Bed, as: 'beds' }] });
    const rurRoomNames = ['Female Ward 1', 'Female Ward 2', 'Male Ward 1', 'Male Ward 2', 'PhilHealth Ward', 'Pedia Ward', 'Isolation Room', 'Mangyan Ward'];
    const rurRooms = allRooms.filter((r) => rurRoomNames.includes(r.room_number));
    const bedsByRoomId = new Map(rurRooms.map((r) => [r.id, r.beds || []]));
    const wardCounters = {};

    for (const [idx, data] of ADMISSION_DATA.entries()) {
      const pNum = idx + 1;
      const parts = data.name.trim().split(/\s+/);
      const firstName = parts.length > 2 ? `${parts[0]} ${parts[1]}` : parts[0];
      const lastName = parts.slice(parts.length > 2 ? 2 : 1).join(' ') || parts[parts.length - 1];
      const kinInfo = DEFAULT_NEXT_OF_KIN[idx];
      const nextOfKin = (data.nextOfKin || kinInfo?.name || `${lastName} Family`).trim();
      const relationship = data.relationship || kinInfo?.rel || 'Relative';
      const emergencyContactAddress = data.emergencyContactAddress || data.homeAddress;
      const doctorUser = doctorList[idx % Math.max(1, doctorList.length)] || fallbackDoctor;
      const clinical = buildClinicalProfile(data);
      const { room, bed } = resolveRurWardAndBed(data, rurRooms, bedsByRoomId, wardCounters);

      console.log(`[${pNum}/${ADMISSION_DATA.length}] Restoring ${data.name} -> ${room.room_number}${bed ? ` / ${bed.bed_number}` : ''}`);

      let patient = await Patient.findOne({ where: { hospital_record_number: data.hospitalNo } });
      if (!patient) {
        patient = await Patient.findOne({ where: { first_name: firstName, last_name: lastName } });
      }

      const patientPayload = {
        hospital_code: data.hospitalCode || '26813',
        hospital_record_number: data.hospitalNo,
        first_name: firstName,
        last_name: lastName,
        age: data.age,
        gender: data.sex,
        date_of_birth: data.dob,
        place_of_birth: data.pob,
        category_of_patient: data.categoryOfPatient,
        address: data.homeAddress,
        civil_status: data.civilStatus,
        religion: data.religion,
        nationality: data.nationality,
        occupation: data.occupation || (data.age <= 5 ? 'Minor / Dependent' : 'Self-Employed'),
        contact_number: '09' + String(171000000 + idx * 1234567).slice(0, 9),
        next_of_kin: nextOfKin,
        relationship,
        emergency_contact_address: emergencyContactAddress,
        patient_type: 'discharged',
        status: 'active',
      };

      if (!patient) {
        patient = await Patient.create(patientPayload);
      } else {
        await patient.update(patientPayload);
      }

      const existingAdmissions = await Admission.findAll({ where: { patient_id: patient.id } });
      for (const oldAdm of existingAdmissions) {
        await NursingActivity.destroy({ where: { admission_id: oldAdm.id } });
        const oldScheds = await MedicationSchedule.findAll({ where: { admission_id: oldAdm.id }, attributes: ['id'] });
        if (oldScheds.length > 0) {
          await MedicationLog.destroy({ where: { schedule_id: oldScheds.map((s) => s.id) } });
        }
        await MedicationSchedule.destroy({ where: { admission_id: oldAdm.id } });
        const oldRxs = await Prescription.findAll({ where: { admission_id: oldAdm.id } });
        for (const rx of oldRxs) {
          await PrescriptionItem.destroy({ where: { prescription_id: rx.id } });
        }
        await Prescription.destroy({ where: { admission_id: oldAdm.id } });
        await QrCode.destroy({ where: { admission_id: oldAdm.id } });
        await Consultation.destroy({ where: { admission_id: oldAdm.id } });
        await oldAdm.destroy();
      }

      const admDate = new Date(data.admissionDate);
      const disDate = new Date(data.dischargeDate);
      const followUpDate = new Date(disDate.getTime() + 7 * 24 * 3600 * 1000);

      const admission = await Admission.create({
        patient_id: patient.id,
        room_id: room.id,
        bed_id: bed ? bed.id : null,
        admitted_by: infoDeskUser.id,
        attending_doctor_id: doctorUser.id,
        assigned_nurse_id: null,
        admission_date: admDate,
        discharge_date: disDate,
        diagnosis: data.admittingDiagnosis,
        consultation_notes: `Service: ${data.service}. Original Ward Ref: ${data.roomNumber}. Admitted via ${data.admittingClerk}.`,
        consultation_status: 'completed',
        admission_entry_type: 'er_standard',
        watcher_count: 1,
        oxygen_required: clinical.contraptions.items.includes('O2'),
        consent_signed: true,
        philhealth_nbb: data.categoryOfPatient === 'PhilHealth',
        side_drip: clinical.sideDrip,
        contraptions: clinical.contraptions,
        special_endorsement: clinical.specialEndorsement,
        treatment_plan: `In-hospital protocol for ${data.admittingDiagnosis}; ${clinical.dietType}; ${clinical.doctorOrders.vs_frequency} vital signs.`,
        progress_notes: `Patient tolerated inpatient regimen cleanly; clinical course ${data.result.toLowerCase()} by discharge.`,
        discharge_requested: false,
        discharge_requested_by: doctorUser.id,
        discharge_requested_at: new Date(disDate.getTime() - 25 * 60000),
        discharge_confirmed_by_desk: true,
        discharge_confirmed_at: disDate,
        final_diagnosis: data.finalDiagnosis,
        icd_code: data.icdCode,
        condition_at_discharge: data.result,
        discharge_disposition: data.disposition,
        complication: 'None',
        surgical_procedure: clinical.surgicalProcedure,
        discharge_summary: `Admitted ${data.daysInHospital} day(s) for ${data.admittingDiagnosis}. Treated in ${room.room_number}. Discharged ${data.result.toLowerCase()} (${data.disposition}).`,
        discharge_notes: `Disposition: ${data.disposition}, Condition: ${data.result}.`,
        follow_up_date: followUpDate,
        follow_up_instructions: clinical.followUpInstructions,
        discharge_slip_data: {
          out_clearance: {
            nurse_station: true,
            radiology: true,
            laboratory: true,
            cashier: true,
            records: true,
          },
          in_equipment: {
            bedpan_urinal: true,
            kidney_basin: true,
            basin: true,
            bed_sheet: true,
            ice_cap: false,
            patient_cap: false,
          },
          philhealth_status: data.categoryOfPatient,
          checked_by: `${infoDeskUser.first_name} ${infoDeskUser.last_name}`,
          remarks: `${data.disposition} — All ward clearances and linens accounted for.`,
        },
        status: 'discharged',
        occupation: patientPayload.occupation,
        category_of_patient: data.categoryOfPatient,
        place_of_birth: data.pob,
        religion: data.religion,
        nationality: data.nationality,
        next_of_kin: nextOfKin,
        relationship,
        emergency_contact_address: emergencyContactAddress,
        source_document: 'seed-hospital-admissions.js',
        source_record_key: `rur-adm-${data.hospitalNo}`,
        source_record_number: pNum,
        source_ward: data.roomNumber,
        source_service: data.service,
        source_admitting_physician: `${doctorUser.first_name} ${doctorUser.last_name}`,
        source_admitting_clerk: data.admittingClerk,
        source_disposition: data.disposition,
        source_result: data.result,
        source_health_insurance_name: data.categoryOfPatient,
        source_icd_rvu_code: data.icdCode,
        source_total_days: data.daysInHospital,
        age_at_admission: data.age,
      });

      await Consultation.create({
        patient_id: patient.id,
        doctor_id: doctorUser.id,
        admission_id: admission.id,
        consultation_type: 'inpatient_initial',
        scheduled_time: new Date(admDate.getTime() - 20 * 60000),
        status: 'admitted',
        admission_required: true,
        department: 'ER',
        chief_complaint: clinical.doctorOrders.signs_symptoms,
        diagnosis: data.admittingDiagnosis,
        admitting_diagnosis: data.admittingDiagnosis,
        vital_signs: clinical.vitals,
        doctor_notes: `ER assessment completed. For admission to ${data.service} (${room.room_number}).`,
        referring_doctor_id: doctorUser.id,
        created_at: new Date(admDate.getTime() - 20 * 60000),
        updated_at: admDate,
      });

      const intakeConsult = await Consultation.create({
        patient_id: patient.id,
        doctor_id: doctorUser.id,
        admission_id: admission.id,
        consultation_type: 'inpatient_initial',
        scheduled_time: admDate,
        status: 'completed',
        admission_required: false,
        department: data.service,
        admitting_diagnosis: data.admittingDiagnosis,
        chief_complaint: clinical.doctorOrders.signs_symptoms,
        diagnosis: data.admittingDiagnosis,
        vital_signs: clinical.vitals,
        doctor_notes: `Admitting orders carried out in ${room.room_number}${bed ? ` (${bed.bed_number})` : ''}.`,
        treatment_plan: admission.treatment_plan,
        progress_notes: `Day 1 Admission Charting completed by Dr. ${doctorUser.first_name} ${doctorUser.last_name}.`,
        history_physical_exam: clinical.historyPhysicalExam,
        review_of_system: clinical.reviewOfSystem,
        doctor_orders: clinical.doctorOrders,
        referring_doctor_id: doctorUser.id,
        created_at: admDate,
        updated_at: new Date(admDate.getTime() + 25 * 60000),
      });

      let lastRoundConsult = intakeConsult;
      const days = data.daysInHospital || 1;
      for (let day = 1; day <= days; day++) {
        const roundTime = new Date(admDate.getTime() + day * 24 * 3600 * 1000);
        roundTime.setHours(9, 15 + ((day * 7) % 30), 0, 0);
        const clampedRound = roundTime < disDate ? roundTime : new Date(disDate.getTime() - 35 * 60000);
        if (clampedRound > admDate) {
          lastRoundConsult = await Consultation.create({
            patient_id: patient.id,
            doctor_id: doctorUser.id,
            admission_id: admission.id,
            consultation_type: 'inpatient_followup',
            scheduled_time: clampedRound,
            status: 'completed',
            department: 'Ward',
            admitting_diagnosis: data.admittingDiagnosis,
            diagnosis: day === days ? data.finalDiagnosis : data.admittingDiagnosis,
            vital_signs: clinical.vitals,
            progress_notes: `Day ${day} Ward Round: Patient status ${data.result.toLowerCase()}. ${day === days ? 'Cleared for discharge with Home Medication Sheet.' : 'Continue current inpatient therapy and monitoring.'}`,
            treatment_plan: day === days ? clinical.followUpInstructions : admission.treatment_plan,
            history_physical_exam: clinical.historyPhysicalExam,
            review_of_system: clinical.reviewOfSystem,
            doctor_orders: {
              ...clinical.doctorOrders,
              note_date: clampedRound.toISOString().slice(0, 10),
              note_time: clampedRound.toISOString().slice(11, 16),
              order_other_notes: day === days ? `May go home (${data.disposition}); final diagnosis ${data.finalDiagnosis}.` : 'Continue present management.',
            },
            referring_doctor_id: doctorUser.id,
            created_at: clampedRound,
            updated_at: new Date(clampedRound.getTime() + 15 * 60000),
          });
        }
      }

      const prescription = await Prescription.create({
        patient_id: patient.id,
        admission_id: admission.id,
        consultation_id: intakeConsult.id,
        doctor_id: doctorUser.id,
        type: 'in_hospital',
        status: 'completed',
        dispensed: true,
        dispensed_at: new Date(admDate.getTime() + 30 * 60000),
        notes: `Inpatient medication orders for ${data.admittingDiagnosis}`,
        prescribed_time: admDate.toTimeString().slice(0, 8),
        created_at: admDate,
        updated_at: disDate,
      });

      const inHospitalQr = await QrCode.create({
        patient_id: patient.id,
        admission_id: admission.id,
        consultation_id: intakeConsult.id,
        prescription_id: prescription.id,
        type: 'in_hospital',
        status: 'bound',
        bound_at: admDate,
        first_scan_date: new Date(admDate.getTime() + 45 * 60000),
        last_scan_date: new Date(disDate.getTime() - 60 * 60000),
      });

      const createdItems = [];
      for (const m of data.meds) {
        const item = await PrescriptionItem.create({
          prescription_id: prescription.id,
          medication_name: m.name,
          dosage: m.dosage,
          dosage_unit: m.unit,
          frequency: m.freq,
          frequency_unit: m.freqUnit,
          duration: m.duration,
          route: m.route,
          instructions: m.instructions,
          interval_hours: m.interval_hours || null,
          start_date: admDate,
          end_date: disDate,
          status: 'completed',
          dispensed: true,
          dispensed_at: new Date(admDate.getTime() + 30 * 60000),
          created_at: admDate,
          updated_at: disDate,
        });
        createdItems.push(item);
      }

      const scheduleItems = createdItems.map((i) => ({
        ...i.toJSON(),
        prescription_id: prescription.id,
        admission_id: admission.id,
        patient_id: patient.id,
      }));
      const generatedDoses = generateSchedulesForItems(scheduleItems, admDate, true);
      const medNurseUser = (await User.findByPk(data.nurseId)) || { id: 36, first_name: 'Ward', last_name: 'Nurse' };
      const schedulesToInsert = [];

      for (const dose of generatedDoses) {
        const doseTime = new Date(dose.scheduled_time);
        if (doseTime >= admDate && doseTime <= disDate) {
          const jitterMs = (((schedulesToInsert.length + idx) % 6) + 2) * 60000;
          const administeredAt = new Date(Math.min(disDate.getTime(), doseTime.getTime() + jitterMs));
          schedulesToInsert.push({
            ...dose,
            status: 'administered',
            administered_by: medNurseUser.id,
            administered_at: administeredAt,
            qr_scan_reference: inHospitalQr.code,
            notes: `Administered by ${medNurseUser.first_name} ${medNurseUser.last_name} via bedside QR scan`,
          });
        }
      }

      if (schedulesToInsert.length > 0) {
        const createdSchedules = await MedicationSchedule.bulkCreate(schedulesToInsert, { returning: true });
        await MedicationLog.bulkCreate(
          createdSchedules.map((cs) => ({
            schedule_id: cs.id,
            patient_id: patient.id,
            action: 'administered',
            performed_by: medNurseUser.id,
            notes: `Bedside QR verified (${inHospitalQr.code}). Administered by ${medNurseUser.first_name} ${medNurseUser.last_name} (${room.room_number})`,
            created_at: cs.administered_at,
          }))
        );

        const nursingActivitiesToCreate = [];
        for (const [sIdx, cs] of createdSchedules.entries()) {
          const item = createdItems.find((it) => it.id === cs.prescription_item_id) || createdItems[0];
          const routeLower = String(item?.route || 'oral').toLowerCase();
          if (routeLower === 'oral') {
            nursingActivitiesToCreate.push({
              admission_id: admission.id,
              patient_id: patient.id,
              performed_by: medNurseUser.id,
              staff_role_context: 'medication_nurse',
              shift: sIdx % 3 === 0 ? 'morning' : sIdx % 3 === 1 ? 'afternoon' : 'night',
              activity_type: 'oral_medication',
              title: `${item.medication_name} ${item.dosage}`,
              details: {
                medication: `${item.medication_name} ${item.dosage}`,
                route_or_site: 'ORAL',
                verified_via: inHospitalQr.code,
              },
              notes: 'Administered via wristband QR scan',
              performed_at: cs.administered_at,
            });
          } else if (routeLower === 'iv' && !String(item.medication_name).toLowerCase().includes('ivf')) {
            nursingActivitiesToCreate.push({
              admission_id: admission.id,
              patient_id: patient.id,
              performed_by: medNurseUser.id,
              staff_role_context: 'medication_nurse',
              shift: 'morning',
              activity_type: 'antibiotic_injection',
              title: `${item.medication_name} ${item.dosage}`,
              details: {
                medication: `${item.medication_name} ${item.dosage}`,
                route_or_site: `${item.route.toUpperCase()} Push / Drip`,
                verified_via: inHospitalQr.code,
              },
              notes: item.instructions || 'Administered per MD order',
              performed_at: cs.administered_at,
            });
          }
        }

        nursingActivitiesToCreate.push({
          admission_id: admission.id,
          patient_id: patient.id,
          performed_by: NURSE_ATTENDANT_ID,
          staff_role_context: 'nursing_attendant',
          shift: 'morning',
          activity_type: 'vital_signs',
          title: `V/S BP:${clinical.vitals.bp} T:${clinical.vitals.temp}`,
          details: {
            bp: clinical.vitals.bp,
            pr: clinical.vitals.pr,
            rr: clinical.vitals.rr,
            temp: clinical.vitals.temp,
            o2_sat: clinical.vitals.o2_sat,
            weight: clinical.vitals.wt,
            diet: clinical.dietType,
            intake_oral: '450 mL',
            intake_iv: clinical.doctorOrders.ivf_fluids.length ? '500 mL' : '0',
            output_urine: '400 mL',
            output_stool: '1',
            output_emesis: '0',
          },
          notes: `Baseline ward vitals & I/O recorded in ${room.room_number}`,
          performed_at: new Date(admDate.getTime() + 60 * 60000),
        });

        if (clinical.doctorOrders.ivf_fluids.length > 0) {
          nursingActivitiesToCreate.push({
            admission_id: admission.id,
            patient_id: patient.id,
            performed_by: NURSE_ATTENDANT_ID,
            staff_role_context: 'nursing_attendant',
            shift: 'afternoon',
            activity_type: 'iv_fluid_start',
            title: `Bot. #1 ${clinical.doctorOrders.ivf_fluids[0]} (8h)`,
            details: {
              bottle_no: '1',
              fluid: clinical.doctorOrders.ivf_fluids[0],
              volume: '1000 mL',
              rate: '30 gtts/min',
              target_hours: '8',
              time_started: admDate.toTimeString().slice(0, 5),
              time_consumed: '8 hrs',
            },
            notes: 'IVF patent, no infiltration noted.',
            performed_at: new Date(admDate.getTime() + 90 * 60000),
          });
        }

        nursingActivitiesToCreate.push({
          admission_id: admission.id,
          patient_id: patient.id,
          performed_by: CHARGE_NURSE_ID,
          staff_role_context: 'charge_nurse',
          shift: 'morning',
          activity_type: 'dar_note',
          title: `Nurse's Note (DAR • Discharge Clearance)`,
          details: {
            data: `Admitted for ${data.admittingDiagnosis}; received prescribed inpatient therapy and monitoring.`,
            assessment: `All orders carried out; patient stable, condition ${data.result.toLowerCase()}.`,
            result: `Discharged via ${data.disposition}; Home Medication Sheet endorsed.`,
          },
          notes: 'Charge Nurse DAR summary verified prior to discharge.',
          performed_at: new Date(disDate.getTime() - 20 * 60000),
        });

        await NursingActivity.bulkCreate(nursingActivitiesToCreate);
      }

      if (clinical.takeHomeMeds.length > 0) {
        const homeRx = await Prescription.create({
          patient_id: patient.id,
          admission_id: admission.id,
          consultation_id: lastRoundConsult.id,
          doctor_id: doctorUser.id,
          type: 'discharge',
          status: 'active',
          dispensed: true,
          dispensed_at: disDate,
          notes: clinical.followUpInstructions,
          prescribed_time: disDate.toTimeString().slice(0, 8),
          created_at: new Date(disDate.getTime() - 15 * 60000),
          updated_at: disDate,
        });

        await PrescriptionItem.bulkCreate(
          clinical.takeHomeMeds.map((hm) => ({
            prescription_id: homeRx.id,
            medication_name: hm.name,
            dosage: hm.dosage,
            dosage_unit: hm.unit,
            frequency: hm.freq,
            frequency_unit: hm.freqUnit,
            duration: hm.duration,
            route: hm.route,
            instructions: hm.instructions,
            interval_hours: hm.interval_hours || null,
            start_date: disDate,
            end_date: followUpDate,
            status: 'active',
            dispensed: true,
            dispensed_at: disDate,
            created_at: disDate,
            updated_at: disDate,
          }))
        );
      }

      await AuditLog.bulkCreate([
        {
          user_id: infoDeskUser.id,
          action: 'patient_admitted',
          entity_type: 'admission',
          entity_id: admission.id,
          details: { patient_id: patient.id, room: room.room_number, bed: bed?.bed_number || null, clerk: data.admittingClerk },
          created_at: admDate,
        },
        {
          user_id: infoDeskUser.id,
          action: 'patient_discharged',
          entity_type: 'admission',
          entity_id: admission.id,
          details: { patient_id: patient.id, final_diagnosis: data.finalDiagnosis, icd_code: data.icdCode, disposition: data.disposition, result: data.result },
          created_at: disDate,
        },
      ]);
    }

    console.log('\n========================================');
    console.log('🎉 ALL 11 RUR ADMISSION RECORDS RESTORED TO FULL WORKFLOW!');
    console.log('========================================\n');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error seeding admissions:', err);
    process.exit(1);
  }
}

seedHospitalAdmissions();
