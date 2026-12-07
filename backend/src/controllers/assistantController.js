const { validationResult } = require('express-validator');
const {
  Patient,
  Prescription,
  PrescriptionItem,
  MedicationSchedule,
  MedicationLog,
  Consultation,
  Admission,
  User,
  Room,
} = require('../models');

const TZ = 'Asia/Manila';

function formatManilaDateTime(dateInput) {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleString('en-US', {
    timeZone: TZ,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function formatManilaTime(dateInput) {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleTimeString('en-US', {
    timeZone: TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function getManilaDayKey(dateInput) {
  const d = new Date(dateInput);
  return d.toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD
}

function formatRelativeMinutes(minutes) {
  const abs = Math.abs(Math.round(minutes));
  const hrs = Math.floor(abs / 60);
  const mins = abs % 60;
  const label = hrs > 0 ? `${hrs}h ${mins}m` : `${mins} min${mins === 1 ? '' : 's'}`;
  if (minutes < 0) return `${label} ago (overdue)`;
  if (minutes === 0) return 'now';
  return `in ${label}`;
}

function formatFrequencyLabel(item) {
  if (!item) return '';
  if (item.interval_hours) {
    return `${item.frequency}x ${item.frequency_unit} (every ${item.interval_hours} hrs)`;
  }
  return `${item.frequency}x ${item.frequency_unit}`;
}

async function loadPatientClinicalContext(userId) {
  const patient = await Patient.findOne({ where: { user_id: userId } });
  if (!patient) return null;

  const [prescriptions, schedules, logs, consultations, admissions] = await Promise.all([
    Prescription.findAll({
      where: { patient_id: patient.id },
      include: [
        { model: PrescriptionItem, as: 'items' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] },
      ],
      order: [['created_at', 'DESC']],
      limit: 10,
    }),
    MedicationSchedule.findAll({
      where: { patient_id: patient.id },
      include: [
        {
          model: PrescriptionItem,
          as: 'prescriptionItem',
          attributes: ['id', 'medication_name', 'dosage', 'frequency', 'frequency_unit', 'interval_hours', 'route', 'duration', 'instructions'],
        },
      ],
      order: [['scheduled_time', 'ASC']],
    }),
    MedicationLog.findAll({
      where: { patient_id: patient.id },
      order: [['created_at', 'DESC']],
      limit: 20,
    }),
    Consultation.findAll({
      where: { patient_id: patient.id },
      include: [{ model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] }],
      order: [['created_at', 'DESC']],
      limit: 5,
    }),
    Admission.findAll({
      where: { patient_id: patient.id },
      include: [
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] },
        { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
      ],
      order: [['admission_date', 'DESC']],
      limit: 3,
    }),
  ]);

  const now = new Date();
  const todayKey = getManilaDayKey(now);

  const pendingSchedules = schedules.filter((s) => s.status === 'pending');
  const upcomingSchedules = pendingSchedules
    .filter((s) => new Date(s.scheduled_time) >= new Date(now.getTime() - 30 * 60000))
    .sort((a, b) => new Date(a.scheduled_time) - new Date(b.scheduled_time));

  const overduePending = pendingSchedules.filter(
    (s) => new Date(s.scheduled_time) < new Date(now.getTime() - 30 * 60000)
  );
  const missedSchedules = schedules.filter((s) => s.status === 'missed');
  const completedSchedules = schedules.filter(
    (s) => s.status === 'completed' || s.status === 'administered'
  );
  const skippedSchedules = schedules.filter((s) => s.status === 'skipped' || s.status === 'refused');

  const evaluatedCount = completedSchedules.length + missedSchedules.length + skippedSchedules.length;
  const adherenceRate =
    evaluatedCount > 0 ? Math.round((completedSchedules.length / evaluatedCount) * 100) : 100;

  const todaySchedules = schedules.filter((s) => getManilaDayKey(s.scheduled_time) === todayKey);

  const allItems = [];
  for (const rx of prescriptions) {
    const docName = rx.doctor
      ? `${rx.doctor.first_name?.startsWith('Dr.') ? '' : 'Dr. '}${rx.doctor.first_name} ${rx.doctor.last_name}`.trim()
      : 'Attending Physician';
    for (const item of rx.items || []) {
      allItems.push({
        id: item.id,
        prescription_id: rx.id,
        prescription_status: rx.status,
        prescription_type: rx.type,
        doctorName: docName,
        medication_name: item.medication_name,
        dosage: item.dosage,
        frequency: item.frequency,
        frequency_unit: item.frequency_unit,
        interval_hours: item.interval_hours,
        route: item.route,
        duration: item.duration,
        instructions: item.instructions,
        status: item.status,
      });
    }
  }

  const activeItems = allItems.filter(
    (it) => it.prescription_status === 'active' && it.status === 'active'
  );

  const nextSchedule = upcomingSchedules[0] || pendingSchedules[0] || null;
  const nextDoseMinutes = nextSchedule
    ? (new Date(nextSchedule.scheduled_time).getTime() - now.getTime()) / 60000
    : null;

  return {
    patient,
    prescriptions,
    allItems,
    activeItems,
    schedules,
    todaySchedules,
    pendingSchedules,
    upcomingSchedules,
    overduePending,
    missedSchedules,
    completedSchedules,
    skippedSchedules,
    adherenceRate,
    logs,
    consultations,
    admissions,
    nextSchedule,
    nextDoseMinutes,
  };
}

function buildContextSummary(ctx) {
  if (!ctx) {
    return {
      linked: false,
      adherenceRate: null,
      pendingCount: 0,
      missedCount: 0,
      activeMedsCount: 0,
      nextDoseLabel: 'Profile not linked',
    };
  }
  const nextMedName = ctx.nextSchedule?.prescriptionItem?.medication_name;
  return {
    linked: true,
    patientName: `${ctx.patient.first_name} ${ctx.patient.last_name}`.trim(),
    adherenceRate: ctx.adherenceRate,
    pendingCount: ctx.pendingSchedules.length,
    missedCount: ctx.missedSchedules.length + ctx.overduePending.length,
    activeMedsCount: ctx.activeItems.length,
    nextDoseLabel: ctx.nextSchedule
      ? `${nextMedName || 'Medication'} · ${formatManilaTime(ctx.nextSchedule.scheduled_time)}`
      : 'No pending doses',
  };
}

const SAFETY_DISCLAIMER =
  'Note: I help you understand your recorded PMed-Aid prescriptions and schedules. Always confirm medical changes or symptoms with your doctor.';

const SAFETY_DISCLAIMER_TL =
  'Paalala: Tinutulungan lang kitang maintindihan ang iyong nakatalang reseta at iskedyul sa PMed-Aid. Kumonsulta pa rin sa iyong doktor kung may babaguhin o nararamdamang sintomas.';

const OUT_OF_SCOPE_REPLY =
  'I can only assist with your PMed-Aid patient care—such as your prescribed medications, dosing schedules, next due doses, missed-dose guidance, adherence history, recorded diagnosis/follow-up instructions, and using the PMed-Aid portal.\n\n' +
  'Please ask a question related to your PMed-Aid prescriptions, schedule, or care record.';

const OUT_OF_SCOPE_REPLY_TL =
  'Pasensya na po, pang-PMed-Aid patient care lang ang kaya kong sagutin—tulad ng mga niresetang gamot, oras ng pag-inom, nakaligtaang dose, adherence history, diagnosis/payo ng doktor, at paggamit ng PMed-Aid portal.\n\n' +
  'Magtanong lamang po ng tungkol sa inyong gamot, iskedyul, o rekord sa klinika.';

const TAGALOG_DETECT_PATTERN =
  /\b(ano|ang|mga|sa|akin|sakin|ko|mo|po|kailan|kelan|paano|pano|gamot|inom|inumin|uminom|nakainom|nireseta|ireseta|reseta|bakit|pwede|pede|bawal|sakit|hilo|lagnat|nakalimutan|nakaligtaan|nalimutan|tapos|nga|lang|naman|kumusta|kamusta|salamat|dok|oras|mamaya|bukas|ngayon|kagabi|kanina|tiyan|tyan|ulo|dibdib|hinga|ubo|sipon|pantal|kati)\b/i;

function isTagalogQuery(text) {
  return TAGALOG_DETECT_PATTERN.test(String(text || ''));
}

const GREETING_PATTERN =
  /^(hi|hello|hey|good morning|good afternoon|good evening|magandang (umaga|tanghali|hapon|gabi)|kumusta|kamusta|thanks|thank you|salamat(\s+po)?|ty)[!.?\s]*$/i;

const IN_SCOPE_PATTERN =
  /(dose|doses|dosage|meds?\b|medic\w*|gamot|inom|inumin|uminom|iinom|nakainom|nainom|painom|reseta|nireseta|ireseta|nagreseta|rx|prescri\w*|schedule|oras|kailan|kelan|susunod|next|upcoming|due|reminder|adherence|compliance|history|miss|missed|forgot|forget|limot|nakalimutan|nalimutan|ligtaan|nakaligtaan|lipas|nalipasan|late|overdue|skip|skipped|confirm|taken|qr|scan|bind|binding|doctor|physician|doktor|\bdok\b|nurse|nars|diagnos\w*|follow[- ]?up|discharge|admission|admitted|clinic|hospital|ospital|klinika|ward|room|kwarto|treatment|symptom|symptoms|nararamdaman|pakiramdam|side effect|allergy|allergic|rash|pantal|kati|makati|dizzy|dizziness|hilo|nahihilo|nausea|vomit|vomiting|suka|nasusuka|sumusuka|chest pain|breathe|breathing|hinga|hingal|swelling|pamamaga|bleed|bleeding|dugo|pain|sakit|sumasakit|masakit|fever|lagnat|ubo|sipon|tiyan|tyan|ulo|dibdib|presyon|tablet|tableta|capsule|kapsula|syrup|\bmg\b|\bml\b|\bmcg\b|\biu\b|oral|frequency|interval|duration|instruction|ilan|beses|pwede|pede|bawal|pagkain|kain|busog|gutom|portal|pmed|assistant|help)/i;

const OFF_TOPIC_BLOCK_PATTERN =
  /\b(ano(?:ng)?\s+english|english\s+ng|tagalog\s+ng|translate|translation|meaning\s+of|joke|riddle|bugtong|tula|poem|kwento|story|lyrics|kanta|recipe|ul[a|o]m|luto|weather|ulan|bagyo|horoscope|math|algebra|solve|coding|programming|python|javascript|html|css|president|presidente|capital\s+of|showbiz|nba|basketball|lotto)\b/i;

function isWithinPmedScope(message, ctx) {
  const q = String(message || '').trim();
  if (!q) return false;
  if (OFF_TOPIC_BLOCK_PATTERN.test(q)) return false;
  if (GREETING_PATTERN.test(q)) return true;
  if (IN_SCOPE_PATTERN.test(q)) return true;

  const lower = q.toLowerCase();
  if (ctx?.allItems?.length) {
    const matchesMed = ctx.allItems.some((item) => {
      const medName = String(item.medication_name || '').toLowerCase();
      if (!medName) return false;
      if (lower.includes(medName)) return true;
      return medName
        .split(/[\s/\-(),]+/)
        .filter((w) => w.length >= 4)
        .some((w) => lower.includes(w));
    });
    if (matchesMed) return true;
  }

  // If Gemini is configured, let Gemini's strict domain-guard handle remaining natural Tagalog/Taglish/slang phrasings
  if (process.env.GEMINI_API_KEY) {
    return true;
  }

  return false;
}

function buildRuleBasedReply(message, ctx) {
  const q = String(message || '').trim().toLowerCase();

  if (!ctx) {
    return {
      reply:
        'Your account is not yet linked to a hospital patient record.\n\n' +
        'To unlock personalized medication reminders, prescription explanations, and adherence summaries:\n' +
        '• Go to your Dashboard or QR Binding page and scan/enter the QR code issued by the clinic.\n' +
        '• Or contact Information Desk staff to link your patient profile.',
      suggestions: ['How does QR code binding work?', 'Where do I confirm a dose?'],
      quickLinks: [{ label: 'Go to Dashboard', path: '/patient' }],
    };
  }

  const firstName = ctx.patient.first_name || 'there';
  const latestConsult = ctx.consultations[0] || null;
  const latestAdmission = ctx.admissions[0] || null;
  const primaryDoctor =
    ctx.activeItems[0]?.doctorName ||
    (latestConsult?.doctor
      ? `${latestConsult.doctor.first_name?.startsWith('Dr.') ? '' : 'Dr. '}${latestConsult.doctor.first_name} ${latestConsult.doctor.last_name}`.trim()
      : null) ||
    (latestAdmission?.doctor
      ? `${latestAdmission.doctor.first_name?.startsWith('Dr.') ? '' : 'Dr. '}${latestAdmission.doctor.first_name} ${latestAdmission.doctor.last_name}`.trim()
      : 'your attending physician');

  const tl = isTagalogQuery(q);

  // 1. Urgent symptoms / side effects triage (check early for safety)
  const emergencyPattern =
    /(chest pain|can't breathe|cannot breathe|shortness of breath|difficulty breathing|swelling|hives|anaphyl|faint|seizure|unconscious|bleeding|suicid|hirap\s+huminga|hindi\s+makahinga|masakit\s+(ang\s+)?dibdib|namamaga|nahimatay|matinding\s+dugo)/i;
  if (emergencyPattern.test(q)) {
    return {
      reply: tl
        ? `Kung nakakaranas ka ng malubhang sintomas (tulad ng pananakit ng dibdib, hirap sa paghinga, pamamaga ng mukha/lalamunan, o pagkahimatay), pumunta agad sa pinakamalapit na Emergency Room o tumawag ng tulong medikal.\n\nKapag ligtas ka na, ipaalam ito kay ${primaryDoctor}.`
        : `If you are experiencing urgent symptoms (such as chest pain, trouble breathing, severe swelling, or heavy bleeding), please seek emergency medical care right away or go to the nearest Emergency Room.\n\nDo not wait for an automated message. Once you are safe, inform ${primaryDoctor} so your treatment plan can be reviewed.`,
      suggestions: tl
        ? ['Ano ang mga gamot ko?', 'Sino ang doktor ko?']
        : ['What are my active medications?', 'Who is my attending doctor?'],
      quickLinks: [{ label: 'View Prescriptions', path: '/patient/prescriptions' }],
    };
  }

  const sideEffectPattern =
    /(side effect|allergy|allergic|rash|dizzy|dizziness|nausea|vomit|stomach|headache|upset|react|pain|fever|symptom|feel bad|unwell|hilo|nahihilo|suka|nasusuka|sumusuka|masakit|sumasakit|lagnat|pantal|kati|makati|pakiramdam|nararamdaman)/i;
  if (sideEffectPattern.test(q)) {
    const medsList = (ctx.activeItems.length ? ctx.activeItems : ctx.allItems.slice(0, 4))
      .map((m) => `• ${m.medication_name} (${m.dosage})`)
      .join('\n');
    return {
      reply: tl
        ? `Kung may kakaiba o masamang nararamdaman pagkatapos uminom ng gamot, huwag basta-bastang itigil ang niresetang gamot nang hindi nagpapakonsulta kay ${primaryDoctor}—maliban kung may senyales ng matinding allergy (hirap huminga, pamamaga, o pantal sa buong katawan), na kailangang dalhin agad sa ER.\n\n` +
          (medsList ? `Mga gamot na nakatala sa iyo:\n${medsList}\n\n` : '') +
          `Tingnan din ang tagubilin ng reseta—may mga gamot na dapat inumin pagkatapos kumain.\n\n${SAFETY_DISCLAIMER_TL}`
        : `If you notice new or uncomfortable symptoms while taking your medicine, do not suddenly stop prescribed treatment without speaking to ${primaryDoctor}—unless you have signs of a severe allergic reaction (trouble breathing, facial/throat swelling, widespread hives), in which case seek emergency care immediately.\n\n` +
          (medsList
            ? `Your recorded medications to mention when calling your doctor:\n${medsList}\n\n`
            : '') +
          `Check your prescription instructions as well—some medicines should be taken after meals to reduce stomach upset.\n\n${SAFETY_DISCLAIMER}`,
      suggestions: tl
        ? ['Ano ang mga nireseta sa akin?', 'Kailan susunod na gamot ko?']
        : ['Check my medication instructions', 'Who is my doctor?', 'When is my next dose?'],
      quickLinks: [{ label: 'Open Prescription List', path: '/patient/prescriptions' }],
    };
  }

  // 2. Specific medication name match (fuzzy token check)
  const matchedMed = ctx.allItems.find((item) => {
    const medName = String(item.medication_name || '').toLowerCase();
    if (!medName) return false;
    if (q.includes(medName)) return true;
    const words = medName.split(/[\s/\-(),]+/).filter((w) => w.length >= 4);
    return words.some((w) => q.includes(w));
  });

  if (matchedMed) {
    const medSchedules = ctx.pendingSchedules.filter(
      (s) => s.prescription_item_id === matchedMed.id
    );
    const nextForMed = medSchedules[0];
    return {
      reply:
        `Here are your PMed-Aid details for **${matchedMed.medication_name}**:\n` +
        `• Dosage: ${matchedMed.dosage} (${matchedMed.route})\n` +
        `• Frequency: ${formatFrequencyLabel(matchedMed)}\n` +
        `• Duration: ${matchedMed.duration}\n` +
        `• Status: ${matchedMed.status}\n` +
        `• Instructions: ${matchedMed.instructions || 'Follow standard doctor directions on your prescription.'}\n` +
        `• Prescribed by: ${matchedMed.doctorName}\n` +
        (nextForMed
          ? `• Next scheduled dose: ${formatManilaDateTime(nextForMed.scheduled_time)}`
          : `• Upcoming pending doses: None currently pending`) +
        `\n\n${SAFETY_DISCLAIMER}`,
      suggestions: ['When is my next dose?', 'What are all my medications?', 'How is my adherence?'],
      quickLinks: [
        { label: 'Medication Schedule', path: '/patient/schedule' },
        { label: 'Prescription List', path: '/patient/prescriptions' },
      ],
    };
  }

  // 3. Missed / forgot dose guidance
  if (/(miss|missed|forgot|forget|late|overdue|skip|skipped|double dose|limot|nakalimutan|nalimutan|ligtaan|nakaligtaan|lipas|nalipasan|nahuli)/i.test(q)) {
    const missedCount = ctx.missedSchedules.length + ctx.overduePending.length;
    const recentMissed = [...ctx.overduePending, ...ctx.missedSchedules]
      .slice(-4)
      .reverse()
      .map(
        (s) =>
          `• ${s.prescriptionItem?.medication_name || 'Medication'} (${s.prescriptionItem?.dosage || ''}) — scheduled ${formatManilaDateTime(s.scheduled_time)}`
      )
      .join('\n');

    return {
      reply:
        (missedCount > 0
          ? `You currently have ${missedCount} missed/overdue dose record(s).\n${recentMissed ? `${recentMissed}\n\n` : '\n'}`
          : `Good news—you don't have any overdue pending doses right now!\n\n`) +
        `General missed-dose guidance:\n` +
        `• If you only recently passed your dose window, follow your prescription schedule and confirm it in **Medication Schedule** once taken.\n` +
        `• If it is almost time for your next scheduled dose, **do not take a double dose** to make up for a missed one unless ${primaryDoctor} specifically instructed you to.\n` +
        `• Contact your clinic or ${primaryDoctor} if you missed multiple doses in a row.\n\n${SAFETY_DISCLAIMER}`,
      suggestions: ['When is my next dose?', 'Show my adherence score', 'How do I confirm a dose?'],
      quickLinks: [
        { label: 'Open Medication Schedule', path: '/patient/schedule' },
        { label: 'View Adherence History', path: '/patient/history' },
      ],
    };
  }

  // 4. Next dose / schedule / today / time questions
  if (/(next|when|schedule|today|tonight|morning|evening|afternoon|take now|due|reminder|kailan|kelan|oras|susunod|mamaya|bukas|ngayon|umaga|tanghali|hapon|gabi)/i.test(q)) {
    const dueList = ctx.upcomingSchedules.slice(0, 5);
    const todayPending = ctx.todaySchedules.filter((s) => s.status === 'pending');
    if (dueList.length === 0 && ctx.pendingSchedules.length === 0) {
      return {
        reply:
          `Hi ${firstName}, you have **no pending doses** scheduled right now.\n` +
          `Your adherence rate across recorded doses is **${ctx.adherenceRate}%** (${ctx.completedSchedules.length} completed).\n\n` +
          `You can check past prescriptions or history anytime from your portal.`,
        suggestions: ['What are my prescriptions?', 'How is my adherence?', 'What was my diagnosis?'],
        quickLinks: [
          { label: 'View Prescription List', path: '/patient/prescriptions' },
          { label: 'Adherence History', path: '/patient/history' },
        ],
      };
    }

    const itemsText = dueList
      .map((s) => {
        const mins = (new Date(s.scheduled_time).getTime() - Date.now()) / 60000;
        const med = s.prescriptionItem;
        const inst = med?.instructions ? ` — ${med.instructions}` : '';
        return `• **${med?.medication_name || 'Medication'}** (${med?.dosage || ''}) at **${formatManilaDateTime(s.scheduled_time)}** (${formatRelativeMinutes(mins)})${inst}`;
      })
      .join('\n');

    return {
      reply:
        `Here are your next upcoming doses (Manila time):\n${itemsText}\n\n` +
        `Today you have **${todayPending.length}** pending dose(s) remaining and **${ctx.todaySchedules.filter((s) => s.status === 'completed' || s.status === 'administered').length}** completed today.\n\n${SAFETY_DISCLAIMER}`,
      suggestions: ['What are my active prescriptions?', 'What if I miss a dose?', 'How do I confirm taking a dose?'],
      quickLinks: [{ label: 'Open Medication Schedule', path: '/patient/schedule' }],
    };
  }

  // 5. Adherence / compliance / progress
  if (/(adherence|compliance|score|progress|how am i doing|rate|history|streak|stats|nakainom|nainom|porsyento|ilan\s+na)/i.test(q)) {
    return {
      reply:
        `Here is your medication adherence summary, ${firstName}:\n` +
        `• Compliance Rate: **${ctx.adherenceRate}%**\n` +
        `• Doses Completed: **${ctx.completedSchedules.length}**\n` +
        `• Pending Upcoming Doses: **${ctx.pendingSchedules.length}**\n` +
        `• Missed / Skipped Doses: **${ctx.missedSchedules.length} missed**, **${ctx.skippedSchedules.length} skipped**\n\n` +
        (ctx.adherenceRate >= 90
          ? `Great consistency! Staying on schedule helps your treatment work effectively.`
          : `Try enabling dose notifications or confirming doses right after meals/bedtime to stay above 90%.`),
      suggestions: ['When is my next dose?', 'Did I miss any doses?', 'What are my prescriptions?'],
      quickLinks: [{ label: 'Open Adherence History', path: '/patient/history' }],
    };
  }

  // 6. Diagnosis / doctor / follow-up / discharge summary
  if (/(diagnos|condition|doctor|physician|follow[- ]?up|discharge|summary|visit|room|treatment|doktor|\bdok\b|ano\s+(ba\s+)?(ang\s+)?sakit)/i.test(q)) {
    const diag =
      latestConsult?.diagnosis ||
      latestAdmission?.final_diagnosis ||
      'No clinical diagnosis text recorded yet.';
    const followUp =
      latestAdmission?.follow_up_instructions ||
      latestConsult?.doctor_notes ||
      latestConsult?.treatment_plan ||
      'Follow your prescribed medication schedule and return for scheduled check-ups.';
    const nextRound = latestConsult?.next_consultation_date
      ? formatManilaDateTime(latestConsult.next_consultation_date)
      : null;

    return {
      reply:
        `Here is your latest recorded clinical summary:\n` +
        `• Attending Physician: **${primaryDoctor}**\n` +
        `• Patient Status: **${String(ctx.patient.patient_type || 'inpatient').replace('_', ' ')}**\n` +
        `• Latest Recorded Diagnosis: ${diag}\n` +
        `• Care / Follow-up Notes: ${followUp}\n` +
        (nextRound ? `• Next Scheduled Consultation: ${nextRound}\n` : '') +
        `\n${SAFETY_DISCLAIMER}`,
      suggestions: ['What are my medications?', 'When is my next dose?', 'How is my adherence?'],
      quickLinks: [{ label: 'View Prescriptions', path: '/patient/prescriptions' }],
    };
  }

  // 7. Prescriptions list / medicines list
  if (/(prescri|medic|meds|drug|pill|tablet|capsule|rx|taking|what do i take|instructions|dosage|reseta|nireseta|ireseta|nagreseta|gamot|inumin|iniinom|paano|pano)/i.test(q)) {
    const listToShow = ctx.activeItems.length > 0 ? ctx.activeItems : ctx.allItems.slice(0, 6);
    if (listToShow.length === 0) {
      return {
        reply:
          `You do not have any prescription items recorded under your profile yet, ${firstName}.\n` +
          `If you were given a printed prescription with a QR code, bind it on the QR Binding page or ask the clinic Information Desk for assistance.`,
        suggestions: ['How does QR binding work?', 'Who is my doctor?'],
        quickLinks: [{ label: 'Open Prescriptions', path: '/patient/prescriptions' }],
      };
    }

    const label = ctx.activeItems.length > 0 ? 'active prescription medications' : 'recorded medications';
    const medLines = listToShow
      .map(
        (m) =>
          `• **${m.medication_name}** — ${m.dosage} (${m.route}), ${formatFrequencyLabel(m)} for ${m.duration}${m.instructions ? ` (${m.instructions})` : ''}`
      )
      .join('\n');

    return {
      reply:
        `You have **${listToShow.length}** ${label}:\n${medLines}\n\n` +
        `Ask me about any specific medicine name for more details, or open your Prescription List.\n\n${SAFETY_DISCLAIMER}`,
      suggestions: [
        listToShow[0] ? `Tell me about ${listToShow[0].medication_name}` : 'When is my next dose?',
        'When is my next dose?',
        'How is my adherence?',
      ],
      quickLinks: [{ label: 'Open Prescription List', path: '/patient/prescriptions' }],
    };
  }

  // 8. Portal / confirm dose / QR code help
  if (/(confirm|mark|taken|qr|scan|bind|how to|how do i|help|use)/i.test(q)) {
    return {
      reply:
        `Here is how to use your **PMed-Aid Patient Portal**:\n` +
        `• **Confirming a Dose**: Open **Medication Schedule**, find your due dose, and click **Confirm Dose** once you have taken it.\n` +
        `• **Viewing Prescriptions**: Open **Prescription List View** to review dosages, frequencies, routes, and instructions from your doctor.\n` +
        `• **Linking a New Prescription QR**: Use the QR Binding option if you received an inpatient or discharge QR code.\n` +
        `• **Tracking Compliance**: Open **Adherence History** to see completed and missed doses.`,
      suggestions: ['When is my next dose?', 'What are my medications?', 'How is my adherence?'],
      quickLinks: [
        { label: 'Medication Schedule', path: '/patient/schedule' },
        { label: 'Prescription List', path: '/patient/prescriptions' },
      ],
    };
  }

  // 9. Greeting or fallback summary
  const nextLine = ctx.nextSchedule
    ? `Your next scheduled dose is **${ctx.nextSchedule.prescriptionItem?.medication_name || 'Medication'}** at **${formatManilaDateTime(ctx.nextSchedule.scheduled_time)}** (${formatRelativeMinutes(ctx.nextDoseMinutes)}).`
    : `You currently have no pending medication doses.`;

  return {
    reply:
      `Hello ${firstName}! I'm your **PMed-Aid Care Assistant**.\n\n` +
      `Quick snapshot of your record:\n` +
      `• Active Medications: **${ctx.activeItems.length}**\n` +
      `• Pending Doses: **${ctx.pendingSchedules.length}**\n` +
      `• Adherence Rate: **${ctx.adherenceRate}%**\n\n` +
      `${nextLine}\n\nYou can ask me about your next dose, medication instructions, missed doses, adherence score, or diagnosis summary.`,
    suggestions: [
      'When is my next dose?',
      'What are my medications?',
      'How is my adherence?',
      'What if I missed a dose?',
    ],
    quickLinks: [
      { label: 'Medication Schedule', path: '/patient/schedule' },
      { label: 'Prescription List', path: '/patient/prescriptions' },
    ],
  };
}

async function generateOptionalLlmReply(message, history, ctx, fallback) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !ctx) return null;

  try {
    const contextBlob = {
      patientName: `${ctx.patient.first_name} ${ctx.patient.last_name}`,
      adherenceRate: `${ctx.adherenceRate}%`,
      completedDoses: ctx.completedSchedules.length,
      missedDoses: ctx.missedSchedules.length,
      pendingDoses: ctx.pendingSchedules.length,
      activeMedications: (ctx.activeItems.length ? ctx.activeItems : ctx.allItems.slice(0, 6)).map((m) => ({
        name: m.medication_name,
        dosage: m.dosage,
        frequency: formatFrequencyLabel(m),
        route: m.route,
        duration: m.duration,
        instructions: m.instructions,
        doctor: m.doctorName,
      })),
      nextUpcomingDoses: ctx.upcomingSchedules.slice(0, 5).map((s) => ({
        medication: s.prescriptionItem?.medication_name,
        dosage: s.prescriptionItem?.dosage,
        timeManila: formatManilaDateTime(s.scheduled_time),
      })),
      latestDiagnosis: ctx.consultations[0]?.diagnosis || ctx.admissions[0]?.final_diagnosis || null,
    };

    const convoHistory = Array.isArray(history)
      ? history
        .slice(-6)
        .map((h) => `${h.role === 'user' ? 'Patient' : 'Assistant'}: ${String(h.content || '').slice(0, 300)}`)
        .join('\n')
      : '';

    const systemPrompt =
      'You are PMed-Aid Care Assistant, a strictly scoped hospital medication assistant for a registered PMed-Aid patient. ' +
      'LANGUAGE RULE: Always match the patient\'s language and style. If the patient writes in Tagalog, Taglish, or casual Filipino slang (for example: "Ano ang mga nireseta sa akin", "Kailan next inom ko", "Nakalimutan ko uminom", "Pano to inumin lods", "Masama pakiramdam ko"), reply in warm, simple, clear Tagalog or Taglish using everyday words that anyone (even patients with limited English literacy) can easily understand. Use English only if the patient asks purely in English. ' +
      'SCOPE RULE: ONLY answer questions directly related to (1) the patient\'s PMed-Aid prescriptions, medications, dosages, schedules, missed doses, and adherence, (2) their recorded diagnosis, doctor, or follow-up instructions, (3) medication side-effect/symptom triage directing them to their doctor or emergency care, or (4) how to use PMed-Aid Patient Portal features (confirming doses, QR binding, viewing schedules). ' +
      'REFUSAL RULE: If the user asks ANY general, unrelated, or unnecessary question (including language translations such as "Ano English ng...", math, coding, trivia, jokes, news, weather, or non-PMed-Aid topics), politely refuse in the SAME language they used (Tagalog/Taglish if Tagalog, English if English) and state that you can only assist with PMed-Aid prescriptions, medication schedules, adherence, and patient care records. Never answer the off-topic question even briefly. ' +
      'GROUNDING RULE: Use ONLY the patient record JSON below plus safe clinical guidance directly relevant to their medications. Never invent prescriptions, dosages, or diagnoses; tell patients to seek emergency care for severe symptoms and consult their doctor before changing medications. ' +
      `Patient Context JSON:\n${JSON.stringify(contextBlob)}`;

    const modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${systemPrompt}\n\nRecent conversation:\n${convoHistory}\n\nPatient question: ${message}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.3, maxOutputTokens: 650 },
        }),
      }
    );

    if (!resp.ok) {
      console.warn(`Optional Gemini API returned HTTP ${resp.status} for model ${modelName}`);
      return null;
    }
    const json = await resp.json();
    const parts = json?.candidates?.[0]?.content?.parts || [];
    const text = parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();
    if (!text) return null;

    return {
      reply: text,
      suggestions: fallback.suggestions,
      quickLinks: fallback.quickLinks,
      engine: 'gemini-rag',
      model: modelName,
    };
  } catch (err) {
    console.warn('Optional LLM fallback triggered:', err.message);
    return null;
  }
}

exports.getOverview = async (req, res, next) => {
  try {
    const ctx = await loadPatientClinicalContext(req.user.id);
    const contextSummary = buildContextSummary(ctx);
    const welcome = buildRuleBasedReply('hello', ctx);

    res.json({
      success: true,
      data: {
        contextSummary,
        welcomeMessage: welcome.reply,
        suggestions: welcome.suggestions,
        quickLinks: welcome.quickLinks,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.chat = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0]?.msg || 'Please enter a valid message.',
        errors: errors.array(),
      });
    }

    const message = String(req.body.message || '').trim();
    const history = Array.isArray(req.body.history) ? req.body.history : [];

    const ctx = await loadPatientClinicalContext(req.user.id);
    const contextSummary = buildContextSummary(ctx);

    if (!isWithinPmedScope(message, ctx)) {
      const tl = isTagalogQuery(message);
      return res.json({
        success: true,
        data: {
          reply: tl ? OUT_OF_SCOPE_REPLY_TL : OUT_OF_SCOPE_REPLY,
          suggestions: tl
            ? [
                'Ano ang mga nireseta sa akin?',
                'Kailan susunod na gamot ko?',
                'Nakalimutan ko uminom, ano gagawin?',
                'How is my adherence?',
              ]
            : [
                'When is my next dose?',
                'What are my medications?',
                'How is my adherence?',
                'What if I missed a dose?',
              ],
          quickLinks: ctx
            ? [
                { label: 'Medication Schedule', path: '/patient/schedule' },
                { label: 'Prescription List', path: '/patient/prescriptions' },
              ]
            : [{ label: 'Go to Dashboard', path: '/patient' }],
          engine: 'scope-guard',
          contextSummary,
          timestamp: new Date().toISOString(),
        },
      });
    }

    const ruleResult = buildRuleBasedReply(message, ctx);
    const llmResult = await generateOptionalLlmReply(message, history, ctx, ruleResult);

    const finalResult = llmResult || { ...ruleResult, engine: 'clinical-nlu' };

    res.json({
      success: true,
      data: {
        reply: finalResult.reply,
        suggestions: finalResult.suggestions || [],
        quickLinks: finalResult.quickLinks || [],
        engine: finalResult.engine,
        contextSummary,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
};
