const { Op } = require('sequelize');
const {
  Patient,
  Admission,
  Consultation,
  Prescription,
  PrescriptionItem,
  MedicationSchedule,
  MedicationLog,
  Room,
  User,
} = require('../models');

const FEATURE_NAMES = [
  'ageVulnerability',
  'dosesPerDayNorm',
  'polypharmacyNorm',
  'chronicCondition',
  'avgDelayNorm',
  'missRateSmoothed',
  'isOutpatient',
  'admissionHistoryNorm',
];

const FEATURE_LABELS = {
  ageVulnerability: 'Age Vulnerability',
  dosesPerDayNorm: 'Dosing Frequency (q4h/q6h)',
  polypharmacyNorm: 'Polypharmacy Count',
  chronicCondition: 'Chronic Comorbidity',
  avgDelayNorm: 'Late Dose Confirmation Delay',
  missRateSmoothed: 'Prior Missed Dose Rate',
  isOutpatient: 'Post-Discharge Home Care',
  admissionHistoryNorm: 'Prior Admission / AMA History',
};

const CACHE_TTL_MS = 2 * 60 * 1000;
let cachedResult = null;
let cachedAt = 0;

function sigmoid(z) {
  if (z > 35) return 1;
  if (z < -35) return 0;
  return 1 / (1 + Math.exp(-z));
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function computeAgeVulnerability(age, dob) {
  let numAge = age;
  if ((numAge === null || numAge === undefined) && dob) {
    const birth = new Date(dob);
    if (!Number.isNaN(birth.getTime())) {
      numAge = Math.abs(new Date(Date.now() - birth.getTime()).getUTCFullYear() - 1970);
    }
  }
  if (numAge === null || numAge === undefined) return 0.25;
  if (numAge <= 5 || numAge >= 65) return 1.0;
  if (numAge <= 12 || numAge >= 55) return 0.65;
  return 0.2;
}

function parseDosesPerDay(item) {
  if (!item) return 1;
  if (item.interval_hours && Number(item.interval_hours) > 0) {
    return clamp(Math.round(24 / Number(item.interval_hours)), 1, 8);
  }
  const freq = Number(item.frequency) || 1;
  if (item.frequency_unit === 'hourly') return clamp(Math.round(24 / Math.max(freq, 1)), 1, 8);
  if (item.frequency_unit === 'weekly') return freq / 7;
  return clamp(freq, 1, 8);
}

const CHRONIC_PATTERNS = [
  { regex: /tuberculosis|\bptb\b|\btb\b/i, label: 'Pulmonary TB', weight: 0.45 },
  { regex: /hypertension|\bhtn\b|hypertensive/i, label: 'Hypertension', weight: 0.35 },
  { regex: /diabetes|\bdm\b/i, label: 'Diabetes Mellitus', weight: 0.40 },
  { regex: /\bcva\b|cerebrovascular|stroke|infarct/i, label: 'Cerebrovascular / Stroke', weight: 0.45 },
  { regex: /asthma|\bcopd\b/i, label: 'Asthma / COPD', weight: 0.30 },
  { regex: /pneumonia|respiratory/i, label: 'Pneumonia / LRTI', weight: 0.25 },
  { regex: /heart|cardiac|coronary|renal|nephr/i, label: 'Cardiorenal Condition', weight: 0.40 },
];

function extractChronicSignals(diagnosisTexts) {
  const combined = diagnosisTexts.filter(Boolean).join(' ; ');
  const matchedLabels = [];
  let weightSum = 0;

  for (const pat of CHRONIC_PATTERNS) {
    if (pat.regex.test(combined)) {
      matchedLabels.push(pat.label);
      weightSum += pat.weight;
    }
  }

  return {
    score: clamp(weightSum, 0, 1),
    labels: matchedLabels,
  };
}

/**
 * Fits L2-regularized Logistic Regression using batch gradient descent
 * with balanced class weights on standardized features.
 */
function fitLogisticRegression(samples) {
  const dim = FEATURE_NAMES.length;
  if (!samples || samples.length < 15) {
    return {
      weights: [0.45, 0.5, 0.38, 0.42, 0.85, 1.35, 0.75, 0.25],
      bias: -1.1,
      means: Array(dim).fill(0.5),
      stds: Array(dim).fill(0.25),
      metrics: {
        modelType: 'Clinical Prior Fallback (Insufficient samples)',
        sampleSize: samples ? samples.length : 0,
        missedSamples: 0,
        accuracy: null,
        trainedAt: new Date().toISOString(),
        featureImportance: [],
      },
    };
  }

  const n = samples.length;
  const posCount = samples.filter((s) => s.label === 1).length;
  const negCount = Math.max(1, n - posCount);
  const posWeight = posCount > 0 ? clamp(negCount / posCount, 1, 12) : 1;

  // Z-score standardization
  const means = Array(dim).fill(0);
  const stds = Array(dim).fill(0);

  for (const s of samples) {
    for (let j = 0; j < dim; j++) means[j] += s.x[j];
  }
  for (let j = 0; j < dim; j++) means[j] /= n;

  for (const s of samples) {
    for (let j = 0; j < dim; j++) {
      const diff = s.x[j] - means[j];
      stds[j] += diff * diff;
    }
  }
  for (let j = 0; j < dim; j++) {
    stds[j] = Math.sqrt(stds[j] / n);
    if (stds[j] < 1e-6) stds[j] = 1;
  }

  const normalized = samples.map((s) => ({
    x: s.x.map((v, j) => (v - means[j]) / stds[j]),
    y: s.label,
    w: s.label === 1 ? posWeight : 1.0,
  }));

  const weights = Array(dim).fill(0);
  let bias = 0;
  const lr = 0.08;
  const l2 = 0.05;
  const epochs = 260;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = Array(dim).fill(0);
    let gradB = 0;
    let totalW = 0;

    for (const row of normalized) {
      let z = bias;
      for (let j = 0; j < dim; j++) z += weights[j] * row.x[j];
      const pred = sigmoid(z);
      const err = (pred - row.y) * row.w;
      gradB += err;
      for (let j = 0; j < dim; j++) gradW[j] += err * row.x[j];
      totalW += row.w;
    }

    bias -= lr * (gradB / totalW);
    for (let j = 0; j < dim; j++) {
      // Projected gradient descent: enforce clinically monotonic non-negative risk coefficients
      weights[j] = Math.max(0, weights[j] - lr * (gradW[j] / totalW + l2 * weights[j]));
    }
  }

  // Evaluate balanced accuracy & log-loss on training records
  let correct = 0;
  let tp = 0;
  let fn = 0;
  for (const row of normalized) {
    let z = bias;
    for (let j = 0; j < dim; j++) z += weights[j] * row.x[j];
    const p = sigmoid(z);
    const predLabel = p >= 0.5 ? 1 : 0;
    if (predLabel === row.y) correct++;
    if (row.y === 1 && predLabel === 1) tp++;
    if (row.y === 1 && predLabel === 0) fn++;
  }

  const featureImportance = FEATURE_NAMES.map((name, idx) => ({
    feature: name,
    label: FEATURE_LABELS[name],
    weight: Math.round(weights[idx] * 1000) / 1000,
  })).sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

  return {
    weights,
    bias,
    means,
    stds,
    metrics: {
      modelType: 'L2-Regularized Logistic Regression + Clinical Prior Hybrid',
      sampleSize: n,
      missedSamples: posCount,
      positiveRate: Math.round((posCount / n) * 1000) / 10,
      accuracy: Math.round((correct / n) * 1000) / 10,
      recallOnMissed: posCount > 0 ? Math.round((tp / (tp + fn)) * 1000) / 10 : 100,
      trainedAt: new Date().toISOString(),
      featureImportance,
    },
  };
}

function predictWithModel(model, featureVec) {
  let z = model.bias;
  for (let j = 0; j < FEATURE_NAMES.length; j++) {
    const scaled = (featureVec[j] - model.means[j]) / model.stds[j];
    z += model.weights[j] * scaled;
  }
  return sigmoid(z);
}

/**
 * Computes clinical prior non-adherence risk (0..1) so newly registered patients
 * without MedicationLog history are still scored meaningfully.
 */
function clinicalAdherencePrior(f) {
  const [
    ageVulnerability,
    dosesPerDayNorm,
    polypharmacyNorm,
    chronicCondition,
    avgDelayNorm,
    missRateSmoothed,
    isOutpatient,
    admissionHistoryNorm,
  ] = f;

  const z =
    -2.15 +
    0.75 * ageVulnerability +
    0.85 * dosesPerDayNorm +
    0.65 * polypharmacyNorm +
    0.7 * chronicCondition +
    1.15 * avgDelayNorm +
    2.45 * missRateSmoothed +
    0.7 * isOutpatient +
    0.35 * admissionHistoryNorm;

  return sigmoid(z);
}

function computeReadmissionRisk(f, amaFlag, adherenceRatePct) {
  const [
    ageVulnerability,
    dosesPerDayNorm,
    polypharmacyNorm,
    chronicCondition,
    avgDelayNorm,
    missRateSmoothed,
    ,
    admissionHistoryNorm,
  ] = f;

  const nonAdhPenalty = adherenceRatePct < 85 ? (85 - adherenceRatePct) / 40 : 0;
  const z =
    -2.35 +
    0.9 * ageVulnerability +
    0.35 * dosesPerDayNorm +
    0.8 * polypharmacyNorm +
    1.4 * chronicCondition +
    0.45 * avgDelayNorm +
    1.1 * missRateSmoothed +
    1.15 * admissionHistoryNorm +
    (amaFlag ? 0.85 : 0) +
    nonAdhPenalty;

  return sigmoid(z);
}

async function computeAllPatientRisks(options = {}) {
  const { forceRefresh = false } = options;
  if (!forceRefresh && cachedResult && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedResult;
  }

  const now = new Date();

  const [patients, admissions, consultations, prescriptions, schedules, logs] = await Promise.all([
    Patient.findAll({
      where: { status: 'active' },
      attributes: ['id', 'first_name', 'last_name', 'age', 'date_of_birth', 'gender', 'patient_type', 'category_of_patient'],
      raw: true,
    }),
    Admission.findAll({
      include: [
        { model: Room, as: 'room', attributes: ['room_number'] },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'assignedNurse', attributes: ['id', 'first_name', 'last_name'] },
      ],
      order: [['admission_date', 'DESC']],
    }),
    Consultation.findAll({
      attributes: ['id', 'patient_id', 'doctor_id', 'diagnosis', 'chief_complaint', 'created_at'],
      include: [{ model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] }],
      order: [['created_at', 'DESC']],
    }),
    Prescription.findAll({
      attributes: ['id', 'patient_id', 'doctor_id', 'type', 'status', 'created_at'],
      include: [{ model: PrescriptionItem, as: 'items', attributes: ['id', 'medication_name', 'frequency', 'frequency_unit', 'interval_hours', 'status'] }],
    }),
    MedicationSchedule.findAll({
      attributes: ['id', 'patient_id', 'prescription_id', 'prescription_item_id', 'admission_id', 'scheduled_time', 'status', 'administered_at'],
      order: [['scheduled_time', 'ASC']],
      raw: true,
    }),
    MedicationLog.findAll({
      attributes: ['id', 'schedule_id', 'patient_id', 'action', 'created_at'],
      raw: true,
    }),
  ]);

  // Index logs by schedule_id
  const logBySchedule = new Map();
  for (const l of logs) {
    if (!logBySchedule.has(l.schedule_id)) {
      logBySchedule.set(l.schedule_id, l);
    }
  }

  // Group contextual records per patient
  const admByPatient = new Map();
  for (const a of admissions) {
    const arr = admByPatient.get(a.patient_id) || [];
    arr.push(a);
    admByPatient.set(a.patient_id, arr);
  }

  const consultByPatient = new Map();
  for (const c of consultations) {
    const arr = consultByPatient.get(c.patient_id) || [];
    arr.push(c);
    consultByPatient.set(c.patient_id, arr);
  }

  const rxByPatient = new Map();
  const itemById = new Map();
  for (const rx of prescriptions) {
    const arr = rxByPatient.get(rx.patient_id) || [];
    arr.push(rx);
    rxByPatient.set(rx.patient_id, arr);
    for (const it of rx.items || []) {
      itemById.set(it.id, it);
    }
  }

  const schedByPatient = new Map();
  for (const s of schedules) {
    const arr = schedByPatient.get(s.patient_id) || [];
    arr.push(s);
    schedByPatient.set(s.patient_id, arr);
  }

  // Precompute patient static clinical metadata for training & scoring
  const patientMeta = new Map();
  for (const p of patients) {
    const pAdms = admByPatient.get(p.id) || [];
    const pConsults = consultByPatient.get(p.id) || [];
    const pRxs = rxByPatient.get(p.id) || [];

    const dxTexts = [
      ...pAdms.map((a) => `${a.diagnosis || ''} ${a.final_diagnosis || ''}`),
      ...pConsults.map((c) => `${c.diagnosis || ''} ${c.chief_complaint || ''}`),
    ];
    const chronic = extractChronicSignals(dxTexts);

    const activeRxs = pRxs.filter((r) => r.status === 'active');
    const sourceRxs = activeRxs.length > 0 ? activeRxs : pRxs;
    const medNames = new Set();
    let maxDosesPerDay = 1;

    for (const r of sourceRxs) {
      for (const it of r.items || []) {
        if (it.medication_name) medNames.add(it.medication_name.trim().toLowerCase());
        const dpd = parseDosesPerDay(it);
        if (dpd > maxDosesPerDay) maxDosesPerDay = dpd;
      }
    }

    const activeAdm = pAdms.find((a) => a.status === 'admitted') || pAdms[0] || null;
    const hasAma = pAdms.some((a) => /against medical advice/i.test(a.source_disposition || a.discharge_notes || ''));
    const ageVuln = computeAgeVulnerability(p.age, p.date_of_birth);
    const polyCount = medNames.size;
    const admNorm = clamp((pAdms.length + (hasAma ? 1 : 0)) / 3, 0, 1);

    patientMeta.set(p.id, {
      patient: p,
      pAdms,
      pConsults,
      pRxs,
      activeAdm,
      hasAma,
      chronic,
      ageVuln,
      maxDosesPerDay,
      polyCount,
      admNorm,
      primaryDiagnosis:
        activeAdm?.final_diagnosis ||
        activeAdm?.diagnosis ||
        pConsults[0]?.diagnosis ||
        pConsults[0]?.chief_complaint ||
        (chronic.labels[0] || 'General Care'),
    });
  }

  // ── Build training dataset chronologically per patient (no leakage) ──
  const trainingSamples = [];
  for (const p of patients) {
    const meta = patientMeta.get(p.id);
    const pScheds = schedByPatient.get(p.id) || [];
    let priorEvaluated = 0;
    let priorMissed = 0;
    let priorDelaySum = 0;
    let priorDelayCount = 0;

    for (const s of pScheds) {
      if (!['completed', 'administered', 'missed', 'refused'].includes(s.status)) continue;
      const item = itemById.get(s.prescription_item_id);
      const itemDpd = item ? parseDosesPerDay(item) : meta.maxDosesPerDay;
      const avgDelay = priorDelayCount > 0 ? priorDelaySum / priorDelayCount : 2.5;
      const smoothedMiss = (priorMissed + 0.35) / (priorEvaluated + 3.5);

      const x = [
        meta.ageVuln,
        clamp(itemDpd / 6, 0, 1),
        clamp(meta.polyCount / 6, 0, 1),
        meta.chronic.score,
        clamp(Math.max(0, avgDelay - 3.0) / 20, 0, 1),
        smoothedMiss,
        s.admission_id ? 0.0 : 1.0,
        meta.admNorm,
      ];

      const label = s.status === 'missed' || s.status === 'refused' ? 1 : 0;
      trainingSamples.push({ x, label });

      // Update rolling history after emitting sample
      priorEvaluated++;
      if (label === 1) {
        priorMissed++;
      } else {
        const log = logBySchedule.get(s.id);
        const ackTime = log?.created_at || s.administered_at;
        if (ackTime && s.scheduled_time) {
          const delayMin = clamp((new Date(ackTime).getTime() - new Date(s.scheduled_time).getTime()) / 60000, 0, 120);
          priorDelaySum += delayMin;
          priorDelayCount++;
        }
      }
    }
  }

  const model = fitLogisticRegression(trainingSamples);

  // ── Score every patient ──
  const scoredPatients = [];

  for (const p of patients) {
    const meta = patientMeta.get(p.id);
    const pScheds = schedByPatient.get(p.id) || [];

    let totalEvaluated = 0;
    let completedCount = 0;
    let missedCount = 0;
    let pendingCount = 0;
    let delaySum = 0;
    let delayCount = 0;
    let nextDueSchedule = null;

    for (const s of pScheds) {
      if (s.status === 'pending') {
        pendingCount++;
        const sTime = new Date(s.scheduled_time);
        if (!nextDueSchedule || sTime < new Date(nextDueSchedule.scheduled_time)) {
          nextDueSchedule = s;
        }
      } else if (s.status === 'completed' || s.status === 'administered') {
        totalEvaluated++;
        completedCount++;
        const log = logBySchedule.get(s.id);
        const ackTime = log?.created_at || s.administered_at;
        if (ackTime && s.scheduled_time) {
          const delayMin = clamp((new Date(ackTime).getTime() - new Date(s.scheduled_time).getTime()) / 60000, 0, 120);
          delaySum += delayMin;
          delayCount++;
        }
      } else if (s.status === 'missed' || s.status === 'refused') {
        totalEvaluated++;
        missedCount++;
      }
    }

    // Skip patients with zero clinical encounters, zero prescriptions, and zero schedules
    if (pScheds.length === 0 && meta.pRxs.length === 0 && meta.pAdms.length === 0 && meta.pConsults.length === 0) {
      continue;
    }

    const avgDelayMin = delayCount > 0 ? Math.round((delaySum / delayCount) * 10) / 10 : 0;
    const adherenceRate = totalEvaluated > 0 ? Math.round((completedCount / totalEvaluated) * 1000) / 10 : 100;
    const smoothedMiss = (missedCount + 0.35) / (totalEvaluated + 3.5);
    const isCurrentlyAdmitted = Boolean(meta.activeAdm && meta.activeAdm.status === 'admitted');
    const isOutpatient = isCurrentlyAdmitted ? 0.0 : 1.0;

    const featureVec = [
      meta.ageVuln,
      clamp(meta.maxDosesPerDay / 6, 0, 1),
      clamp(meta.polyCount / 6, 0, 1),
      meta.chronic.score,
      clamp(Math.max(0, (delayCount > 0 ? avgDelayMin : 3.0) - 3.0) / 20, 0, 1),
      smoothedMiss,
      isOutpatient,
      meta.admNorm,
    ];

    const mlProb = predictWithModel(model, featureVec);
    const priorProb = clinicalAdherencePrior(featureVec);
    const nonAdherenceProb = clamp(0.65 * mlProb + 0.35 * priorProb, 0.02, 0.98);
    const readmissionProb = computeReadmissionRisk(featureVec, meta.hasAma, adherenceRate);

    const nonAdherenceRisk = Math.round(nonAdherenceProb * 100);
    const readmissionRisk = Math.round(readmissionProb * 100);
    const riskScore = Math.round((0.62 * nonAdherenceProb + 0.38 * readmissionProb) * 100);

    let riskTier = 'low';
    if (riskScore >= 68 || nonAdherenceRisk >= 72) riskTier = 'critical';
    else if (riskScore >= 50 || nonAdherenceRisk >= 55) riskTier = 'high';
    else if (riskScore >= 32) riskTier = 'moderate';

    // Explainable risk drivers
    const riskFactors = [];
    if (missedCount > 0) riskFactors.push(`${missedCount}/${totalEvaluated} missed doses (${adherenceRate}% adh)`);
    if (avgDelayMin >= 3.5) riskFactors.push(`+${avgDelayMin}m avg confirmation delay`);
    if (meta.maxDosesPerDay >= 3) riskFactors.push(`High freq (${meta.maxDosesPerDay}x/day)`);
    if (meta.polyCount >= 3) riskFactors.push(`Polypharmacy (${meta.polyCount} meds)`);
    if (meta.chronic.labels.length > 0) riskFactors.push(`Chronic: ${meta.chronic.labels.slice(0, 2).join(', ')}`);
    if (p.age !== null && p.age !== undefined && p.age <= 5) riskFactors.push(`Pediatric (age ${p.age})`);
    else if (p.age !== null && p.age !== undefined && p.age >= 65) riskFactors.push(`Geriatric (age ${p.age})`);
    if (meta.hasAma) riskFactors.push('Prior AMA Discharge');
    if (isCurrentlyAdmitted) riskFactors.push('Active Inpatient');
    else if (riskFactors.length < 3) riskFactors.push('Post-Discharge Care');

    let recommendation = 'Continue standard schedule monitoring.';
    if (riskTier === 'critical') {
      recommendation = isCurrentlyAdmitted
        ? 'Priority bedside verification 15 min before next due round.'
        : 'Immediate caregiver/patient follow-up call + simplify dosing schedule.';
    } else if (riskTier === 'high') {
      recommendation = nextDueSchedule
        ? 'Send pre-dose reminder 15–20 min before next scheduled window.'
        : 'Schedule adherence review & post-discharge clinical check-in.';
    } else if (riskTier === 'moderate') {
      recommendation = 'Monitor confirmation latency; reinforce QR scan reminders.';
    }

    const latestDoctor =
      meta.activeAdm?.doctor ||
      meta.pConsults[0]?.doctor ||
      null;

    scoredPatients.push({
      patientId: p.id,
      patientName: `${p.first_name} ${p.last_name}`.trim(),
      age: p.age,
      gender: p.gender,
      patientType: isCurrentlyAdmitted ? 'admitted' : p.patient_type,
      isAdmitted: isCurrentlyAdmitted,
      roomNumber: isCurrentlyAdmitted ? (meta.activeAdm?.room?.room_number || 'Ward') : 'Discharged',
      attendingDoctorId: latestDoctor?.id || null,
      attendingDoctor: latestDoctor ? `Dr. ${latestDoctor.first_name} ${latestDoctor.last_name}`.replace(/^Dr\.\s+Dr\./, 'Dr.') : 'Unassigned',
      assignedNurseId: meta.activeAdm?.assignedNurse?.id || null,
      assignedNurse: meta.activeAdm?.assignedNurse
        ? `${meta.activeAdm.assignedNurse.first_name} ${meta.activeAdm.assignedNurse.last_name}`
        : null,
      diagnosis: meta.primaryDiagnosis,
      riskScore,
      riskTier,
      nonAdherenceRisk,
      readmissionRisk,
      adherenceRate,
      avgDelayMinutes: avgDelayMin,
      missedDoses: missedCount,
      totalEvaluatedDoses: totalEvaluated,
      pendingDoses: pendingCount,
      polypharmacyCount: meta.polyCount,
      maxDailyFrequency: meta.maxDosesPerDay,
      nextDueDose: nextDueSchedule
        ? {
            scheduleId: nextDueSchedule.id,
            scheduledTime: nextDueSchedule.scheduled_time,
            medicationName: itemById.get(nextDueSchedule.prescription_item_id)?.medication_name || 'Medication',
            minutesUntilDue: Math.round((new Date(nextDueSchedule.scheduled_time).getTime() - now.getTime()) / 60000),
          }
        : null,
      riskFactors: riskFactors.slice(0, 4),
      recommendation,
    });
  }

  scoredPatients.sort((a, b) => {
    if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore;
    return b.nonAdherenceRisk - a.nonAdherenceRisk;
  });

  const criticalCount = scoredPatients.filter((p) => p.riskTier === 'critical').length;
  const highCount = scoredPatients.filter((p) => p.riskTier === 'high').length;
  const moderateCount = scoredPatients.filter((p) => p.riskTier === 'moderate').length;
  const avgNonAdh = scoredPatients.length
    ? Math.round((scoredPatients.reduce((acc, p) => acc + p.nonAdherenceRisk, 0) / scoredPatients.length) * 10) / 10
    : 0;
  const avgReadm = scoredPatients.length
    ? Math.round((scoredPatients.reduce((acc, p) => acc + p.readmissionRisk, 0) / scoredPatients.length) * 10) / 10
    : 0;

  cachedResult = {
    summary: {
      totalEvaluatedPatients: scoredPatients.length,
      criticalCount,
      highRiskCount: criticalCount + highCount,
      moderateCount,
      avgNonAdherenceRisk: avgNonAdh,
      avgReadmissionRisk: avgReadm,
      modelMetrics: model.metrics,
    },
    patients: scoredPatients,
  };
  cachedAt = Date.now();

  return cachedResult;
}

function invalidateRiskCache() {
  cachedAt = 0;
}

module.exports = {
  computeAllPatientRisks,
  invalidateRiskCache,
};
