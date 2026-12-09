require('dotenv').config();
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { sequelize } = require('../src/models');
const { restoreAdmissionsBatch } = require('./lib/admissionWorkflowSeeder');

function extractArray(relPath, varName) {
  const full = path.resolve(__dirname, relPath);
  const code = fs.readFileSync(full, 'utf8');
  const start = code.indexOf(`const ${varName} =`);
  const end = code.indexOf('async function', start);
  const snippet = `${code.slice(start, end)}\nmodule.exports = ${varName};`;
  const mod = { exports: [] };
  vm.runInNewContext(snippet, { module: mod, exports: mod.exports });
  return mod.exports;
}

function calcAge(dob) {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return 30;
  return Math.max(0, Math.abs(new Date(Date.now() - d.getTime()).getUTCFullYear() - 1970));
}

function derivePob(address) {
  const parts = String(address || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) return parts.slice(-2).join(', ');
  return parts[0] || 'Oriental Mindoro';
}

function mapIcdCode(diagnosis) {
  const dx = String(diagnosis || '').toLowerCase();
  if (dx.includes('t2dm') || dx.includes('diabetes')) return 'E11.9';
  if (dx.includes('dyslipidemia') && dx.includes('urti')) return 'E78.5 J06.9';
  if (dx.includes('dyslipidemia')) return 'E78.5';
  if (dx.includes('gerd') && dx.includes('strain')) return 'K21.9 M62.8';
  if (dx.includes('kidney')) return 'N20.0';
  if (dx.includes('asthma') && dx.includes('heart')) return 'J45.9 I50.9';
  if (dx.includes('fracture')) return 'S92.9';
  if (dx.includes('hypertension') && dx.includes('strain')) return 'I10 M62.8';
  if (dx.includes('hypertension')) return 'I10';
  if (dx.includes('carbuncle')) return 'L02.6';
  if (dx.includes('strain') && dx.includes('uti')) return 'M62.8 N39.0';
  if (dx.includes('strain')) return 'M62.8';
  if (dx.includes('acute gastritis')) return 'K29.1';
  if (dx.includes('gastritis')) return 'K29.7';
  if (dx.includes('gastroenteritis') || /\bage\b/.test(dx)) return 'A09.9';
  if (dx.includes('hepatitis')) return 'B15.9';
  if (dx.includes('headache') && dx.includes('urti')) return 'G44.2 J06.9';
  if (dx.includes('urti')) return 'J06.9';
  if (dx.includes('osteoarthritis')) return 'M19.9';
  return 'Z00.0';
}

function buildKin(item, idx) {
  const parentName = item.account?.parent_name;
  if (parentName) {
    const clean = parentName.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const rel = /\(([^)]+)\)/.exec(parentName)?.[1] || 'Parent';
    return { nextOfKin: clean, relationship: rel };
  }
  const rels = ['Spouse', 'Parent', 'Sibling', 'Child', 'Relative'];
  const givenNames = ['Elena', 'Ramon', 'Teresita', 'Crisanto', 'Lourdes', 'Eduardo', 'Marissa', 'Danilo', 'Nelia', 'Arturo'];
  const ln = item.patient.last_name;
  return {
    nextOfKin: `${givenNames[idx % givenNames.length]} ${ln}`,
    relationship: rels[idx % rels.length],
  };
}

function inferStayDays(diagnosis) {
  const dx = String(diagnosis || '').toLowerCase();
  if (dx.includes('asthma') || dx.includes('heart') || dx.includes('fracture') || dx.includes('carbuncle') || dx.includes('hepatitis') || dx.includes('gastroenteritis') || /\bage\b/.test(dx) || dx.includes('stage ii') || dx.includes('stage 2')) {
    return 2;
  }
  return 1;
}

function mapService(item, age) {
  if (age <= 15) return 'PEDIATRICS';
  const dx = String(item.consultation?.diagnosis || '').toLowerCase();
  if (dx.includes('fracture') || dx.includes('carbuncle')) return 'SURGERY / ORTHO';
  return 'MEDICAL';
}

function toAdmissionRecord(item, idx, sourceFile) {
  const p = item.patient;
  const age = calcAge(p.date_of_birth);
  const rawStart = item.times?.consultStart || item.consultation?.scheduled_time || '2026-11-04 09:30:00';
  const admissionDate = new Date(rawStart);
  const daysInHospital = inferStayDays(item.consultation?.diagnosis);
  const dischargeDate = new Date(admissionDate.getTime() + daysInHospital * 24 * 3600 * 1000);
  dischargeDate.setHours(14 + (idx % 3), 15 + ((idx * 7) % 35), 0, 0);

  const hospitalSeq = 26901 + idx;
  const hospitalNo = String(hospitalSeq).padStart(15, '0');
  const { nextOfKin, relationship } = buildKin(item, idx);
  const diag = item.consultation?.diagnosis || 'Clinical Observation';

  return {
    hospitalNo,
    hospitalCode: '26813',
    firstName: p.first_name,
    lastName: p.last_name,
    age,
    sex: p.gender,
    dob: p.date_of_birth,
    pob: derivePob(p.address),
    civilStatus: p.civil_status || 'single',
    religion: 'Roman Catholic',
    nationality: 'Filipino',
    categoryOfPatient: age >= 60 ? 'Senior Citizen' : 'PhilHealth',
    homeAddress: p.address,
    contactNumber: p.contact_number,
    nextOfKin,
    relationship,
    emergencyContactAddress: p.address,
    service: mapService(item, age),
    admissionDate,
    dischargeDate,
    daysInHospital,
    admittingClerk: idx % 2 === 0 ? 'RAYMOND MOSQUERA LUHA' : 'MARIA JANICA GRADO',
    admittingDiagnosis: diag,
    finalDiagnosis: diag,
    icdCode: mapIcdCode(diag),
    disposition: 'Discharged',
    result: 'Improved',
    chiefComplaint: item.consultation?.chief_complaint || diag,
    doctorNotes: item.consultation?.doctor_notes || null,
    vitals: item.consultation?.vital_signs || {},
    homeMeds: item.prescriptions || [],
    sourceDocument: sourceFile,
    sourceRecordKey: `rur-opd-adm-${hospitalSeq}`,
  };
}

async function run() {
  try {
    await sequelize.authenticate();
    const nov19Raw = extractArray('../seed-nov19-patients.js', 'NOV19_PATIENTS');
    const realRaw = extractArray('../seed-real-patients.js', 'REAL_PATIENTS_DATA');

    const clinicalNov19 = nov19Raw.filter((r) => !/essentially well/i.test(r.consultation?.diagnosis || ''));
    const allRecords = [
      ...clinicalNov19.map((item, idx) => toAdmissionRecord(item, idx, 'seed-nov19-patients.js')),
      ...realRaw.map((item, idx) => toAdmissionRecord(item, clinicalNov19.length + idx, 'seed-real-patients.js')),
    ];

    console.log(`🔄 Restoring ${allRecords.length} OPD clinical cases as completed discharged admissions...`);
    const count = await restoreAdmissionsBatch(allRecords);
    console.log(`\n🎉 Successfully imported ${count} OPD clinical records as full-workflow discharged admissions!`);
    process.exit(0);
  } catch (err) {
    console.error('❌ Failed to seed OPD admissions:', err);
    process.exit(1);
  }
}

run();
