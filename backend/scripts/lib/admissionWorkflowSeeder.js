const {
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
  AuditLog,
} = require('../../src/models');
const { generateSchedulesForItems } = require('../../src/utils/scheduleGenerator');

const ATTENDING_DOCTOR_IDS = [52, 51, 53, 54]; // Gonzales, Sulit, Sonio, Tesnado
const CHARGE_NURSE_ID = 34; // Salvador R. Lusaya Jr.
const NURSE_ATTENDANT_ID = 35; // Andrea Amor Ureta
const MEDICATION_NURSE_POOL = [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50];

function resolveRurWardAndBed(record, rurRooms, bedsByRoomId, counters) {
  const findRoom = (num) => rurRooms.find((r) => r.room_number.toLowerCase() === num.toLowerCase());
  const dx = String(record.admittingDiagnosis || '').toLowerCase();
  const svc = String(record.service || '').toLowerCase();

  let targetRoom = null;
  if (record.preferredWard) {
    targetRoom = findRoom(record.preferredWard);
  }
  if (!targetRoom) {
    if (dx.includes('hepatitis') || dx.includes('tuberculosis')) {
      targetRoom = findRoom('Isolation Room');
    } else if (record.age <= 17 || svc.includes('pedia')) {
      targetRoom = findRoom('Pedia Ward');
    } else if (record.categoryOfPatient === 'PhilHealth' && (record.index % 5 === 4)) {
      targetRoom = findRoom('PhilHealth Ward');
    } else if (record.sex === 'female') {
      counters.f = (counters.f || 0) + 1;
      targetRoom = counters.f % 2 === 1 ? findRoom('Female Ward 1') : findRoom('Female Ward 2');
    } else {
      counters.m = (counters.m || 0) + 1;
      targetRoom = counters.m % 2 === 1 ? findRoom('Male Ward 1') : findRoom('Male Ward 2');
    }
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

function buildWorkflowArtifacts(record) {
  const dx = `${record.admittingDiagnosis} ${record.finalDiagnosis}`.toLowerCase();
  const isResp = dx.includes('asthma') || dx.includes('urti') || dx.includes('pneumonia') || dx.includes('bronchitis');
  const isGi = dx.includes('gastritis') || dx.includes('gerd') || dx.includes('gastroenteritis') || dx.includes('age') || dx.includes('hepatitis');
  const isCardio = dx.includes('hypertension') || dx.includes('heart') || dx.includes('dyslipidemia') || dx.includes('t2dm') || dx.includes('diabetes');
  const isOrtho = dx.includes('fracture') || dx.includes('strain') || dx.includes('osteoarthritis') || dx.includes('carbuncle');
  const isRenal = dx.includes('kidney') || dx.includes('uti');

  const rawV = record.vitals || {};
  const vitals = {
    bp: rawV.bp || (record.age <= 12 ? '90/60' : isCardio ? '140/90' : '110/70'),
    hr: rawV.hr || rawV.pr || (record.age <= 12 ? '110' : '82'),
    pr: rawV.pr || rawV.hr || (record.age <= 12 ? '110' : '82'),
    rr: rawV.rr || (record.age <= 12 ? '26' : '20'),
    temp: rawV.temp || rawV.t || (isGi || isResp ? '37.8' : '36.6'),
    wt: rawV.wt || (record.age <= 12 ? '16' : '58'),
    ht: rawV.ht || (record.age <= 12 ? '95' : '160'),
    o2_sat: rawV.o2_sat || (isResp ? '96' : '98'),
  };

  const ivNeeded = dx.includes('age') || dx.includes('gastroenteritis') || dx.includes('asthma') || dx.includes('heart failure') || dx.includes('fracture') || dx.includes('carbuncle');
  const ivFluidName = record.age <= 12 ? 'D5 0.3 NaCl 500mL' : 'D5 LRS 1L';
  const sideDrip = ivNeeded
    ? (dx.includes('asthma') ? 'Hydrocortisone 100mg IVTT q8h' : dx.includes('carbuncle') ? 'Cefuroxime 750mg IVTT q8h ANST(-)' : `${ivFluidName} @ 30 gtts/min`)
    : 'None';

  const contraptionItems = [];
  if (dx.includes('asthma') || dx.includes('heart failure')) contraptionItems.push('O2', 'Pulse Ox');
  else if (isResp) contraptionItems.push('Pulse Ox');
  else if (dx.includes('fracture')) contraptionItems.push('Others');
  else contraptionItems.push('None');

  const contraptions = {
    items: contraptionItems,
    o2_lpm: contraptionItems.includes('O2') ? '2' : '',
    others: dx.includes('fracture') ? 'Elastic bandage / splint on (R) foot' : '',
  };

  const dietType = dx.includes('t2dm') || dx.includes('diabetes')
    ? 'Low Sugar, Low Fat Diet'
    : isCardio
      ? 'Low Salt, Low Fat Diet'
      : isGi
        ? 'Soft / BRAT Diet'
        : 'Diet as Tolerated (DAT)';

  const diagnostics = dx.includes('t2dm')
    ? ['FBS / HbA1c', 'Lipid Profile', 'Urinalysis']
    : dx.includes('kidney') || dx.includes('uti')
      ? ['Urinalysis', 'KUB Ultrasound', 'Creatinine']
      : dx.includes('asthma') || dx.includes('heart')
        ? ['CBC w/ Platelet', 'Chest X-Ray (PA/AP)', '12-Lead ECG']
        : dx.includes('fracture')
          ? ['X-Ray (R) Foot AP/Oblique', 'CBC w/ Platelet']
          : dx.includes('hepatitis')
            ? ['Liver Function Tests (SGPT/SGOT)', 'Hepatitis A IgM', 'CBC']
            : ['CBC w/ Platelet', 'Urinalysis'];

  const pertinent = [];
  if (isResp) pertinent.push('Cough', 'Fever');
  if (isGi) pertinent.push('Abdominal Pain');
  if (isCardio) pertinent.push('Headache', 'Dizziness');
  if (isOrtho) pertinent.push('Localized Pain');
  if (pertinent.length === 0) pertinent.push('General Malaise');

  const historyPhysicalExam = {
    general_survey: 'Awake, alert, coherent, cooperative, not in acute distress',
    sensorium_status: 'Awake and Alert',
    history_present_illness: record.chiefComplaint
      ? `Patient presented with "${record.chiefComplaint}" leading to evaluation and inpatient management for ${record.admittingDiagnosis}.`
      : `Evaluated for ${record.admittingDiagnosis} and admitted for inpatient stabilization and medication monitoring.`,
    past_medical_history: record.doctorNotes || (isCardio ? 'History of elevated blood pressure / metabolic risk' : 'No known drug allergies'),
    family_history: isCardio ? 'Familial hypertension / diabetes' : 'Unremarkable',
    social_personal_history: record.age <= 15 ? 'Lives with parent/guardian' : 'Non-reactive social history',
    smoker: false,
    smoker_details: '',
    alcoholic: false,
    alcoholic_details: '',
    pertinent_symptoms: pertinent,
    pain_site: isOrtho ? 'Musculoskeletal / Extremity' : isGi ? 'Epigastric / Abdominal' : '',
    other_symptom: '',
    altered_sensorium_notes: '',
    pe_systems: {
      heent: { findings: ['Anicteric sclerae, pink palpebral conjunctiva'], others: '' },
      chest_lungs: { findings: [isResp ? 'Occasional wheezes / rhonchi' : 'Symmetrical chest expansion, clear breath sounds'], others: '' },
      cvs: { findings: [dx.includes('heart') ? 'S1/S2 distinct, mild tachycardia controlled' : 'Normal rate, regular rhythm, no murmurs'], others: '' },
      abdomen: { findings: [isGi ? 'Soft, mild epigastric tenderness, normoactive bowel sounds' : 'Flat, soft, non-tender'], others: '' },
      gu_ie: { findings: [isRenal ? 'Mild CVA / suprapubic tenderness noted on admission' : 'Grossly normal / deferred'], others: '' },
      skin_extremities: { findings: [isOrtho ? 'Localized tenderness/swelling at affected site, intact pulses' : 'Warm, no cyanosis, good capillary refill'], others: '' },
      neuro_exam: { findings: ['Intact cranial nerves, GCS 15'], others: '' },
    },
  };

  const reviewOfSystem = {
    general: { symptoms: pertinent.includes('Fever') ? ['Fever'] : [], others: '' },
    skin: { symptoms: dx.includes('carbuncle') ? ['Localized skin swelling / erythema'] : [], others: '' },
    eye: { symptoms: [], others: '' },
    ear: { symptoms: [], others: '' },
    nose: { symptoms: dx.includes('urti') ? ['Nasal congestion'] : [], others: '' },
    mouth: { symptoms: [], others: '' },
    throat: { symptoms: dx.includes('urti') ? ['Throat irritation'] : [], others: '' },
    neck: { symptoms: [], others: '' },
    breast: { symptoms: [], others: '' },
    pulmonary: { symptoms: isResp ? ['Cough'] : [], others: '' },
    cardiac: { symptoms: dx.includes('heart') ? ['Dyspnea on exertion'] : [], others: '' },
    vascular: { symptoms: [], others: '' },
    gastro_intestinal: { symptoms: isGi ? ['Abdominal discomfort'] : [], others: '' },
    genito_urinary: { symptoms: isRenal ? ['Urinary frequency / dysuria check'] : [], others: '' },
    musculoskeletal: { symptoms: isOrtho ? ['Joint / muscle pain'] : [], others: '' },
    neurologic: { symptoms: dx.includes('headache') || isCardio ? ['Headache'] : [], others: '' },
    endocrine: { symptoms: dx.includes('t2dm') ? ['Polyuria / polydipsia check'] : [], others: '' },
    hematopoietic: { symptoms: [], others: '' },
    psychiatric: { symptoms: [], others: '' },
  };

  const admDateStr = record.admissionDate.toISOString().slice(0, 10);
  const admTimeStr = record.admissionDate.toISOString().slice(11, 16);
  const doctorOrders = {
    note_date: admDateStr,
    note_time: admTimeStr,
    admit_to_service: record.service,
    secure_consent: true,
    diet_type: dietType,
    diet_others: '',
    ivf_fluids: ivNeeded ? [ivFluidName] : [],
    ivf_rate: ivNeeded ? '30' : '',
    ivf_unit: 'gtts/min',
    npo_hours: '',
    vs_frequency: 'q4h',
    io_frequency: 'q8h',
    diagnostics,
    diagnostics_others: '',
    medicines_anst_notes: 'Verify allergies; administer scheduled inpatient medications on time.',
    signs_symptoms: record.chiefComplaint || pertinent.join(', '),
    order_other_notes: `Admitted under ${record.service}; monitor clinical response.`,
  };

  // Build inpatient subset (stay duration) while preserving exact full meds for Home Medication Sheet
  const inpatientMeds = (record.homeMeds || []).map((m) => ({
    ...m,
    duration: `${record.daysInHospital} ${record.daysInHospital === 1 ? 'day' : 'days'}`,
  }));
  if (ivNeeded) {
    inpatientMeds.unshift({
      medication_name: ivFluidName,
      dosage: record.age <= 12 ? '500 mL' : '1000 mL',
      frequency: 1,
      frequency_unit: 'daily',
      duration: `${record.daysInHospital} ${record.daysInHospital === 1 ? 'day' : 'days'}`,
      route: 'iv',
      instructions: 'IVF regulated at 30 gtts/min',
      interval_hours: '24',
    });
  }

  return {
    vitals,
    sideDrip,
    contraptions,
    specialEndorsement: `Strict ${dietType}; VS ${doctorOrders.vs_frequency}; ${ivNeeded ? `Monitor ${sideDrip}` : 'Oral meds & comfort care'}.`,
    dietType,
    historyPhysicalExam,
    reviewOfSystem,
    doctorOrders,
    inpatientMeds,
    ivNeeded,
    ivFluidName,
    surgicalProcedure: 'None',
    followUpInstructions: `Continue prescribed take-home medications on schedule. Maintain ${dietType}. Follow-up at RUR OPD after 7 days or sooner if symptoms worsen.`,
  };
}

async function restoreAdmissionsBatch(records) {
  const infoDeskUser = (await User.findOne({ where: { role: 'info_desk' } })) || { id: 3, first_name: 'Info Desk', last_name: 'Staff' };
  const doctorList = await User.findAll({ where: { id: ATTENDING_DOCTOR_IDS } });
  const fallbackDoctor = doctorList[0] || (await User.findOne({ where: { role: 'doctor' } }));

  const allRooms = await Room.findAll({ include: [{ model: Bed, as: 'beds' }] });
  const rurRoomNames = ['Female Ward 1', 'Female Ward 2', 'Male Ward 1', 'Male Ward 2', 'PhilHealth Ward', 'Pedia Ward', 'Isolation Room', 'Mangyan Ward'];
  const rurRooms = allRooms.filter((r) => rurRoomNames.includes(r.room_number));
  const bedsByRoomId = new Map(rurRooms.map((r) => [r.id, r.beds || []]));
  const wardCounters = {};

  let imported = 0;

  for (const [idx, rec] of records.entries()) {
    const doctorUser = doctorList[idx % Math.max(1, doctorList.length)] || fallbackDoctor;
    const medNurseId = rec.nurseId || MEDICATION_NURSE_POOL[idx % MEDICATION_NURSE_POOL.length];
    const medNurseUser = (await User.findByPk(medNurseId)) || { id: medNurseId, first_name: 'Ward', last_name: 'Nurse' };
    const clinical = buildWorkflowArtifacts(rec);
    const { room, bed } = resolveRurWardAndBed({ ...rec, index: idx }, rurRooms, bedsByRoomId, wardCounters);

    let patient = await Patient.findOne({ where: { hospital_record_number: rec.hospitalNo } });
    if (!patient) {
      patient = await Patient.findOne({ where: { first_name: rec.firstName, last_name: rec.lastName } });
    }

    const patientPayload = {
      hospital_code: rec.hospitalCode || '26813',
      hospital_record_number: rec.hospitalNo,
      first_name: rec.firstName,
      last_name: rec.lastName,
      age: rec.age,
      gender: rec.sex,
      date_of_birth: rec.dob,
      place_of_birth: rec.pob,
      category_of_patient: rec.categoryOfPatient,
      address: rec.homeAddress,
      civil_status: rec.civilStatus || 'single',
      religion: rec.religion || 'Roman Catholic',
      nationality: rec.nationality || 'Filipino',
      occupation: rec.occupation || (rec.age <= 15 ? 'Student / Minor' : 'Self-Employed'),
      contact_number: rec.contactNumber || '09170000000',
      next_of_kin: rec.nextOfKin,
      relationship: rec.relationship,
      emergency_contact_address: rec.emergencyContactAddress || rec.homeAddress,
      patient_type: 'discharged',
      status: 'active',
    };

    if (!patient) {
      patient = await Patient.create(patientPayload);
    } else {
      await patient.update(patientPayload);
    }

    // Idempotent clean for this specific historical patient before re-creating full workflow records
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

    const admDate = rec.admissionDate;
    const disDate = rec.dischargeDate;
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
      diagnosis: rec.admittingDiagnosis,
      consultation_notes: `Service: ${rec.service}. Admitted via ${rec.admittingClerk || 'Info Desk Staff'}.`,
      consultation_status: 'completed',
      admission_entry_type: 'er_standard',
      watcher_count: 1,
      oxygen_required: clinical.contraptions.items.includes('O2'),
      consent_signed: true,
      philhealth_nbb: rec.categoryOfPatient === 'PhilHealth',
      side_drip: clinical.sideDrip,
      contraptions: clinical.contraptions,
      special_endorsement: clinical.specialEndorsement,
      treatment_plan: `Inpatient protocol for ${rec.admittingDiagnosis}; ${clinical.dietType}; ${clinical.doctorOrders.vs_frequency} vital signs.`,
      progress_notes: `Patient completed inpatient management with ${rec.result.toLowerCase()} response.`,
      discharge_requested: false,
      discharge_requested_by: doctorUser.id,
      discharge_requested_at: new Date(disDate.getTime() - 25 * 60000),
      discharge_confirmed_by_desk: true,
      discharge_confirmed_at: disDate,
      final_diagnosis: rec.finalDiagnosis,
      icd_code: rec.icdCode,
      condition_at_discharge: rec.result,
      discharge_disposition: rec.disposition,
      complication: 'None',
      surgical_procedure: clinical.surgicalProcedure,
      discharge_summary: `Admitted ${rec.daysInHospital} day(s) for ${rec.admittingDiagnosis} in ${room.room_number}. Discharged ${rec.result.toLowerCase()} (${rec.disposition}).`,
      discharge_notes: `Disposition: ${rec.disposition}, Condition: ${rec.result}.`,
      follow_up_date: followUpDate,
      follow_up_instructions: clinical.followUpInstructions,
      discharge_slip_data: {
        out_clearance: { nurse_station: true, radiology: true, laboratory: true, cashier: true, records: true },
        in_equipment: { bedpan_urinal: true, kidney_basin: true, basin: true, bed_sheet: true, ice_cap: false, patient_cap: false },
        philhealth_status: rec.categoryOfPatient,
        checked_by: `${infoDeskUser.first_name} ${infoDeskUser.last_name}`,
        remarks: `${rec.disposition} — All ward clearances and equipment accounted for.`,
      },
      status: 'discharged',
      occupation: patientPayload.occupation,
      category_of_patient: rec.categoryOfPatient,
      place_of_birth: rec.pob,
      religion: patientPayload.religion,
      nationality: patientPayload.nationality,
      next_of_kin: rec.nextOfKin,
      relationship: rec.relationship,
      emergency_contact_address: patientPayload.emergency_contact_address,
      source_document: rec.sourceDocument,
      source_record_key: rec.sourceRecordKey,
      source_record_number: idx + 1,
      source_ward: room.room_number,
      source_service: rec.service,
      source_admitting_physician: `${doctorUser.first_name} ${doctorUser.last_name}`,
      source_admitting_clerk: rec.admittingClerk || 'Info Desk Staff',
      source_disposition: rec.disposition,
      source_result: rec.result,
      source_health_insurance_name: rec.categoryOfPatient,
      source_icd_rvu_code: rec.icdCode,
      source_total_days: rec.daysInHospital,
      age_at_admission: rec.age,
    });

    // Consultations: Pre-admission referral + Day 1 3-step chart + Daily rounds
    await Consultation.create({
      patient_id: patient.id,
      doctor_id: doctorUser.id,
      admission_id: admission.id,
      consultation_type: 'inpatient_initial',
      scheduled_time: new Date(admDate.getTime() - 20 * 60000),
      status: 'admitted',
      admission_required: true,
      department: 'OPD / ER',
      chief_complaint: rec.chiefComplaint || rec.admittingDiagnosis,
      diagnosis: rec.admittingDiagnosis,
      admitting_diagnosis: rec.admittingDiagnosis,
      vital_signs: clinical.vitals,
      doctor_notes: rec.doctorNotes || `Assessed and endorsed for inpatient admission to ${room.room_number}.`,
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
      department: rec.service,
      admitting_diagnosis: rec.admittingDiagnosis,
      chief_complaint: rec.chiefComplaint || rec.admittingDiagnosis,
      diagnosis: rec.admittingDiagnosis,
      vital_signs: clinical.vitals,
      doctor_notes: rec.doctorNotes || `Admitting orders encoded in ${room.room_number}.`,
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
    for (let day = 1; day <= rec.daysInHospital; day++) {
      const roundTime = new Date(admDate.getTime() + day * 24 * 3600 * 1000);
      roundTime.setHours(9, 10 + ((day * 9 + idx) % 40), 0, 0);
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
          admitting_diagnosis: rec.admittingDiagnosis,
          diagnosis: day === rec.daysInHospital ? rec.finalDiagnosis : rec.admittingDiagnosis,
          vital_signs: clinical.vitals,
          progress_notes: `Day ${day} Ward Round: Patient condition ${rec.result.toLowerCase()}. ${day === rec.daysInHospital ? 'Cleared for discharge with Home Medication Sheet.' : 'Continue inpatient medications and monitoring.'}`,
          treatment_plan: day === rec.daysInHospital ? clinical.followUpInstructions : admission.treatment_plan,
          history_physical_exam: clinical.historyPhysicalExam,
          review_of_system: clinical.reviewOfSystem,
          doctor_orders: {
            ...clinical.doctorOrders,
            note_date: clampedRound.toISOString().slice(0, 10),
            note_time: clampedRound.toISOString().slice(11, 16),
            order_other_notes: day === rec.daysInHospital ? `May go home (${rec.disposition}); final diagnosis ${rec.finalDiagnosis}.` : 'Continue current regimen.',
          },
          referring_doctor_id: doctorUser.id,
          created_at: clampedRound,
          updated_at: new Date(clampedRound.getTime() + 15 * 60000),
        });
      }
    }

    // Completed In-Hospital Prescription + Bound QR + Schedules/Logs + Nursing Activities
    const inHospitalRx = await Prescription.create({
      patient_id: patient.id,
      admission_id: admission.id,
      consultation_id: intakeConsult.id,
      doctor_id: doctorUser.id,
      type: 'in_hospital',
      status: 'completed',
      dispensed: true,
      dispensed_at: new Date(admDate.getTime() + 30 * 60000),
      notes: `Inpatient orders for ${rec.admittingDiagnosis}`,
      prescribed_time: admDate.toTimeString().slice(0, 8),
      created_at: admDate,
      updated_at: disDate,
    });

    const inHospitalQr = await QrCode.create({
      patient_id: patient.id,
      admission_id: admission.id,
      consultation_id: intakeConsult.id,
      prescription_id: inHospitalRx.id,
      type: 'in_hospital',
      status: 'bound',
      bound_at: admDate,
      first_scan_date: new Date(admDate.getTime() + 45 * 60000),
      last_scan_date: new Date(disDate.getTime() - 60 * 60000),
    });

    const createdInItems = await PrescriptionItem.bulkCreate(
      clinical.inpatientMeds.map((m) => ({
        prescription_id: inHospitalRx.id,
        medication_name: m.medication_name,
        dosage: m.dosage,
        frequency: Number(m.frequency) || 1,
        frequency_unit: m.frequency_unit || 'daily',
        duration: m.duration || `${rec.daysInHospital} days`,
        route: m.route || 'oral',
        instructions: m.instructions || 'Administer as ordered',
        interval_hours: m.interval_hours || (Number(m.frequency) > 0 ? String(Math.round(24 / Number(m.frequency))) : '24'),
        start_date: admDate,
        end_date: disDate,
        status: 'completed',
        dispensed: true,
        dispensed_at: new Date(admDate.getTime() + 30 * 60000),
        created_at: admDate,
        updated_at: disDate,
      })),
      { returning: true }
    );

    const scheduleItems = createdInItems.map((i) => ({
      ...i.toJSON(),
      prescription_id: inHospitalRx.id,
      admission_id: admission.id,
      patient_id: patient.id,
    }));
    const generatedDoses = generateSchedulesForItems(scheduleItems, admDate, true);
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

    const nursingActivitiesToCreate = [];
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

      for (const [sIdx, cs] of createdSchedules.entries()) {
        const item = createdInItems.find((it) => it.id === cs.prescription_item_id) || createdInItems[0];
        const routeLower = String(item?.route || 'oral').toLowerCase();
        if (!String(item?.medication_name || '').toLowerCase().includes('lrs') && !String(item?.medication_name || '').toLowerCase().includes('nacl')) {
          nursingActivitiesToCreate.push({
            admission_id: admission.id,
            patient_id: patient.id,
            performed_by: medNurseUser.id,
            staff_role_context: 'medication_nurse',
            shift: sIdx % 3 === 0 ? 'morning' : sIdx % 3 === 1 ? 'afternoon' : 'night',
            activity_type: routeLower === 'iv' || routeLower === 'im' ? 'antibiotic_injection' : 'oral_medication',
            title: `${item.medication_name} ${item.dosage}`,
            details: {
              medication: `${item.medication_name} ${item.dosage}`,
              route_or_site: routeLower.toUpperCase(),
              verified_via: inHospitalQr.code,
            },
            notes: 'Administered via wristband QR scan',
            performed_at: cs.administered_at,
          });
        }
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
        intake_iv: clinical.ivNeeded ? '500 mL' : '0',
        output_urine: '400 mL',
        output_stool: '1',
        output_emesis: '0',
      },
      notes: `Baseline ward vitals & I/O recorded in ${room.room_number}`,
      performed_at: new Date(admDate.getTime() + 40 * 60000),
    });

    if (clinical.ivNeeded) {
      nursingActivitiesToCreate.push({
        admission_id: admission.id,
        patient_id: patient.id,
        performed_by: NURSE_ATTENDANT_ID,
        staff_role_context: 'nursing_attendant',
        shift: 'afternoon',
        activity_type: 'iv_fluid_start',
        title: `Bot. #1 ${clinical.ivFluidName} (8h)`,
        details: {
          bottle_no: '1',
          fluid: clinical.ivFluidName,
          volume: rec.age <= 12 ? '500 mL' : '1000 mL',
          rate: '30 gtts/min',
          target_hours: '8',
          time_started: admDate.toTimeString().slice(0, 5),
          time_consumed: '8 hrs',
        },
        notes: 'IV line patent, no signs of phlebitis.',
        performed_at: new Date(admDate.getTime() + 65 * 60000),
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
        data: `Admitted for ${rec.admittingDiagnosis}; received ordered medications and supportive care.`,
        assessment: `Stable vital signs; symptoms ${rec.result.toLowerCase()} upon discharge evaluation.`,
        result: `Discharged via ${rec.disposition}; Home Medication Sheet reviewed with patient/kin.`,
      },
      notes: 'Charge Nurse DAR endorsement signed prior to discharge.',
      performed_at: new Date(disDate.getTime() - 20 * 60000),
    });

    await NursingActivity.bulkCreate(nursingActivitiesToCreate);

    // Take-Home Discharge Prescription (Home Medication Sheet, NO QR)
    if (rec.homeMeds && rec.homeMeds.length > 0) {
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
        rec.homeMeds.map((hm) => ({
          prescription_id: homeRx.id,
          medication_name: hm.medication_name,
          dosage: hm.dosage,
          frequency: Number(hm.frequency) || 1,
          frequency_unit: hm.frequency_unit || 'daily',
          duration: hm.duration || '7 days',
          route: hm.route || 'oral',
          instructions: hm.instructions || 'Take as prescribed',
          interval_hours: hm.interval_hours || (Number(hm.frequency) > 0 ? String(Math.round(24 / Number(hm.frequency))) : '24'),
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
        details: { patient_id: patient.id, room: room.room_number, bed: bed?.bed_number || null, source: rec.sourceDocument },
        created_at: admDate,
      },
      {
        user_id: infoDeskUser.id,
        action: 'patient_discharged',
        entity_type: 'admission',
        entity_id: admission.id,
        details: { patient_id: patient.id, final_diagnosis: rec.finalDiagnosis, icd_code: rec.icdCode, disposition: rec.disposition, result: rec.result },
        created_at: disDate,
      },
    ]);

    imported++;
    console.log(`[${imported}/${records.length}] Restored OPD-to-Admission: ${rec.firstName} ${rec.lastName} -> ${room.room_number}${bed ? ` / ${bed.bed_number}` : ''}`);
  }

  return imported;
}

module.exports = { restoreAdmissionsBatch };
