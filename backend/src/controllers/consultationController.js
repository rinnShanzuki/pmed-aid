const { Consultation, Patient, User, QrCode, AuditLog, Prescription, PrescriptionItem, Notification, Admission, Room } = require('../models');
const { validationResult } = require('express-validator');
const { notifyInfoDesk } = require('../utils/notificationHelper');
const { resolveTodayDoctor } = require('./doctorScheduleController');
const { getManilaDayBounds } = require('../utils/timezone');
const sequelize = require('../config/db');
const { Op } = require('sequelize');
const { getIo } = require('../socket');

async function enrichConsultations(consultations) {
  const enriched = [];
  for (const c of consultations) {
    const plain = c.toJSON ? c.toJSON() : { ...c };
    if (plain.patient_id && (plain.consultation_type === 'inpatient_initial' || plain.consultation_type === 'inpatient_followup' || plain.admission_id)) {
      const priorOpd = await Consultation.findOne({
        where: {
          patient_id: plain.patient_id,
          admission_required: true,
        },
        include: [
          { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] }
        ],
        order: [['created_at', 'DESC']]
      });
      plain.prior_opd_consultation = priorOpd ? (priorOpd.toJSON ? priorOpd.toJSON() : priorOpd) : null;
    }
    if (plain.admission_id && plain.consultation_type === 'inpatient_followup') {
      const [initialWard, latestCompleted] = await Promise.all([
        Consultation.findOne({
          where: {
            admission_id: plain.admission_id,
            consultation_type: 'inpatient_initial',
          },
          attributes: ['id', 'history_physical_exam', 'review_of_system', 'doctor_orders', 'progress_notes', 'treatment_plan', 'vital_signs', 'chief_complaint', 'created_at', 'updated_at'],
          order: [['created_at', 'DESC']],
        }),
        Consultation.findOne({
          where: {
            admission_id: plain.admission_id,
            id: { [Op.ne]: plain.id },
            status: 'completed',
          },
          attributes: ['id', 'consultation_type', 'doctor_orders', 'progress_notes', 'treatment_plan', 'vital_signs', 'doctor_notes', 'created_at', 'updated_at'],
          order: [['created_at', 'DESC']],
        }),
      ]);
      const latestOrdersSource = latestCompleted || initialWard;
      plain.admission_hp = initialWard?.history_physical_exam || null;
      plain.admission_ros = initialWard?.review_of_system || null;
      plain.admission_initial_orders = latestOrdersSource?.doctor_orders || null;
      plain.admission_last_progress_notes = latestOrdersSource?.progress_notes || null;
      plain.admission_last_treatment_plan = latestOrdersSource?.treatment_plan || null;
      plain.admission_last_vitals = latestOrdersSource?.vital_signs || null;
      plain.admission_last_round_date = latestOrdersSource?.updated_at || latestOrdersSource?.created_at || null;
    }
    enriched.push(plain);
  }
  return enriched;
}

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

    const {
      patient_id,
      notes,
      department,
      chief_complaint,
      vital_signs,
      scheduled_time,
      consultation_type,
      admission_id,
      start_now,
    } = req.body;
    let doctor_id = req.body.doctor_id;

    // Auto-assign whoever the attending physician is scheduled/on-duty for today
    if (!doctor_id) {
      const todayDoc = await resolveTodayDoctor();
      if (!todayDoc) {
        return res.status(400).json({
          success: false,
          message: 'No attending physician is scheduled or on duty for today. Please ask the duty doctor to activate their schedule in the Doctor Portal.',
        });
      }
      doctor_id = todayDoc.id;
    }

    const resolvedType = ['inpatient_initial', 'inpatient_followup'].includes(consultation_type)
      ? consultation_type
      : 'inpatient_initial';

    if (start_now === true || start_now === 'true') {
      const { end: todayEnd } = getManilaDayBounds(new Date(), 0);
      const outcome = await sequelize.transaction(async (t) => {
        const existingActive = await Consultation.findOne({
          where: {
            patient_id,
            [Op.or]: [
              { status: 'in_session' },
              {
                status: 'waiting',
                [Op.or]: [
                  { scheduled_time: null },
                  { scheduled_time: { [Op.lte]: todayEnd } },
                ],
              },
            ],
          },
          order: [['created_at', 'DESC']],
          transaction: t,
        });

        if (existingActive) {
          return { existing: existingActive, invalidatedIds: [] };
        }

        const futureScheduled = await Consultation.findAll({
          where: {
            patient_id,
            status: 'waiting',
            scheduled_time: { [Op.gt]: todayEnd },
          },
          order: [['scheduled_time', 'ASC']],
          transaction: t,
        });

        const latestScheduled = futureScheduled[0] || null;
        const activeAdmission = admission_id
          ? await Admission.findByPk(admission_id, { transaction: t })
          : await Admission.findOne({
              where: { patient_id, status: { [Op.in]: ['admitted', 'pending_transfer'] } },
              order: [['admission_date', 'DESC']],
              transaction: t,
            });

        const resolvedAdmissionId = activeAdmission?.id || latestScheduled?.admission_id || admission_id || null;
        const lastCompleted = !latestScheduled
          ? await Consultation.findOne({
              where: { patient_id, status: { [Op.in]: ['completed', 'admitted'] } },
              order: [['updated_at', 'DESC']],
              transaction: t,
            })
          : null;

        const seed = latestScheduled || lastCompleted;
        const invalidatedIds = futureScheduled.map((c) => c.id);

        if (invalidatedIds.length > 0) {
          await Notification.destroy({
            where: { related_consultation_id: { [Op.in]: invalidatedIds } },
            transaction: t,
          });
          await Consultation.destroy({
            where: { id: { [Op.in]: invalidatedIds } },
            transaction: t,
          });
        }

        const created = await Consultation.create({
          patient_id,
          doctor_id,
          admission_id: resolvedAdmissionId,
          referring_doctor_id: seed?.referring_doctor_id || null,
          status: 'in_session',
          consultation_type: resolvedAdmissionId ? 'inpatient_followup' : resolvedType,
          department: resolvedAdmissionId ? 'Ward' : (department || 'ER'),
          chief_complaint: chief_complaint || seed?.chief_complaint || null,
          vital_signs: vital_signs || seed?.vital_signs || null,
          admitting_diagnosis: seed?.admitting_diagnosis || activeAdmission?.diagnosis || seed?.diagnosis || null,
          diagnosis: seed?.diagnosis || activeAdmission?.diagnosis || null,
          treatment_plan: seed?.treatment_plan || activeAdmission?.treatment_plan || null,
          progress_notes: activeAdmission?.progress_notes || seed?.progress_notes || null,
          scheduled_time: null,
          notes: notes || (invalidatedIds.length > 0
            ? 'Consultation started early by attending physician (scheduled round invalidated).'
            : 'Consultation started by attending physician.'),
        }, { transaction: t });

        return { created, invalidatedIds };
      });

      const targetId = outcome.existing ? outcome.existing.id : outcome.created.id;
      const full = await Consultation.findByPk(targetId, {
        include: [
          { model: Patient, as: 'patient' },
          { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] },
          {
            model: Admission,
            as: 'admission',
            include: [{ model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] }],
          },
        ],
      });

      if (!outcome.existing) {
        await AuditLog.create({
          user_id: req.user.id,
          action: outcome.invalidatedIds.length > 0 ? 'consultation_reopened_early' : 'consultation_started',
          entity_type: 'consultation',
          entity_id: targetId,
          details: {
            patient_id,
            doctor_id,
            admission_id: full.admission_id,
            invalidated_scheduled_ids: outcome.invalidatedIds,
          },
          ip_address: req.ip,
        });
      }

      const io = getIo();
      if (io) {
        if (outcome.invalidatedIds.length > 0) {
          io.emit('consultation:updated', { invalidated_ids: outcome.invalidatedIds, timestamp: new Date() });
        }
        if (!outcome.existing) {
          io.emit('consultation:created', { consultation: full, timestamp: new Date() });
        }
      }

      return res.status(outcome.existing ? 200 : 201).json({
        success: true,
        already_active: Boolean(outcome.existing),
        invalidated_count: outcome.invalidatedIds.length,
        data: full,
      });
    }

    const consultation = await Consultation.create({
      patient_id,
      doctor_id,
      admission_id: admission_id || null,
      status: 'waiting', // Explicitly set to waiting - NEW CONSULTATIONS START HERE
      consultation_type: resolvedType,
      notes,
      department: department || 'ER',
      chief_complaint,
      vital_signs,
      scheduled_time
    });

    const p = await Patient.findByPk(patient_id);
    await Notification.create({
      user_id: doctor_id,
      title: 'New ER / Consultation Patient',
      message: `${p.first_name} ${p.last_name} has proceeded to ER and is queued for your evaluation.`,
      type: 'alert',
      priority: 'medium',
      related_consultation_id: consultation.id
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'consultation_created',
      entity_type: 'consultation',
      entity_id: consultation.id,
      details: { patient_id, doctor_id },
      ip_address: req.ip,
    });

    const full = await Consultation.findByPk(consultation.id, {
      include: [
        { model: Patient, as: 'patient' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
      ],
    });
    
    // Emit real-time event to all connected clients
    const io = getIo();
    io.emit('consultation:created', {
      consultation: full,
      timestamp: new Date()
    });
    
    res.status(201).json({ success: true, data: full });
  } catch (error) { next(error); }
};

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status) {
      const statuses = req.query.status.split(',');
      where.status = statuses;
    }
    if (req.query.doctor_id) where.doctor_id = req.query.doctor_id;
    if (req.query.patient_id) where.patient_id = req.query.patient_id;
    if (req.query.admission_required !== undefined) {
      where.admission_required = req.query.admission_required === 'true';
    }
    // Only fetch consultations without an admission if specified
    if (req.query.pending_admission === 'true') {
      where.admission_id = null;
    }
    if (req.query.consultation_type) {
      const types = req.query.consultation_type.split(',');
      where.consultation_type = types.length > 1 ? types : types[0];
    } else if (req.query.admission_required === undefined && req.query.include_opd !== 'true') {
      where.consultation_type = { [Op.in]: ['inpatient_initial', 'inpatient_followup'] };
    }

    if (req.user && req.user.role === 'doctor' && !req.query.patient_id && !req.query.admission_id) {
      where.doctor_id = req.user.id;
    }
    if (req.query.due_only === 'true') {
      const { end: todayEnd } = getManilaDayBounds(new Date(), 0);
      where[Op.or] = [
        { scheduled_time: null },
        { scheduled_time: { [Op.lte]: todayEnd } },
      ];
    }

    const consultations = await Consultation.findAll({
      where,
      include: [
        { model: Patient, as: 'patient' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] },
        { model: User, as: 'referringDoctor', attributes: ['id', 'first_name', 'last_name', 'department'] },
        { model: Prescription, as: 'prescriptions', attributes: ['id', 'status', 'type', 'created_at'], required: false },
        {
          model: Admission,
          as: 'admission',
          include: [
            { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
            { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] }
          ]
        }
      ],
      order: [
        [sequelize.literal('scheduled_time IS NULL'), 'ASC'],
        ['scheduled_time', 'ASC'],
        ['created_at', 'ASC']
      ],
    });

    const enriched = await enrichConsultations(consultations);
    res.json({ success: true, data: enriched });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const consultation = await Consultation.findByPk(req.params.id, {
      include: [
        { model: Patient, as: 'patient' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] },
        { model: User, as: 'referringDoctor', attributes: ['id', 'first_name', 'last_name', 'department'] },
        {
          model: Admission,
          as: 'admission',
          include: [
            { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
            { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department'] }
          ]
        }
      ],
    });
    if (!consultation) return res.status(404).json({ success: false, message: 'Consultation not found.' });

    const enrichedList = await enrichConsultations([consultation]);
    res.json({ success: true, data: enrichedList[0] });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const consultation = await Consultation.findByPk(req.params.id);
    if (!consultation) return res.status(404).json({ success: false, message: 'Consultation not found.' });

    await consultation.update(req.body);
    
    const updated = await Consultation.findByPk(consultation.id, {
      include: [
        { model: Patient, as: 'patient' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
      ],
    });
    
    // Emit real-time event
    const io = getIo();
    io.emit('consultation:updated', {
      consultation: updated,
      timestamp: new Date()
    });
    
    res.json({ success: true, data: updated });
  } catch (error) { next(error); }
};

exports.requestAdmission = async (req, res, next) => {
  try {
    const consultation = await Consultation.findByPk(req.params.id, {
      include: [{ model: Patient, as: 'patient' }],
    });
    if (!consultation) return res.status(404).json({ success: false, message: 'Consultation not found.' });

    await consultation.update({
      admission_required: true,
      diagnosis: req.body.diagnosis || consultation.diagnosis,
      doctor_notes: req.body.doctor_notes || consultation.doctor_notes,
      chief_complaint: req.body.chief_complaint || consultation.chief_complaint,
      vital_signs: req.body.vital_signs || consultation.vital_signs,
      status: 'completed',
    });

    if (consultation.patient) {
      await consultation.patient.update({ patient_type: 'pending_admission' });
    }

    await notifyInfoDesk({
      type: 'alert',
      title: 'Admission Required',
      message: `Dr. requested admission for ${consultation.patient?.first_name || 'a patient'} ${consultation.patient?.last_name || ''}. Please assign a room.`,
      priority: 'high',
      related_consultation_id: consultation.id,
    });

    if (req.body.handover === true) {
      const prescription = await Prescription.create({
        consultation_id: consultation.id,
        patient_id: consultation.patient_id,
        doctor_id: req.user.id,
        type: 'in_hospital',
        status: 'pending_encoding',
        notes: req.body.doctor_notes || consultation.doctor_notes,
      });
      await notifyInfoDesk({
        type: 'alert',
        title: 'Prescription Handover',
        message: `Dr. has handed over an admission prescription for ${consultation.patient?.first_name || 'a patient'} ${consultation.patient?.last_name || ''}. Ready for encoding.`,
        priority: 'high',
        related_prescription_id: prescription.id,
      });
    }

    await AuditLog.create({
      user_id: req.user.id,
      action: 'admission_requested',
      entity_type: 'consultation',
      entity_id: consultation.id,
      details: { patient_id: consultation.patient_id },
      ip_address: req.ip,
    });

    // Emit real-time event
    const io = getIo();
    if (io) {
      const enriched = await Consultation.findByPk(consultation.id, {
        include: [
          { model: Patient, as: 'patient' },
          { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        ],
      });
      io.emit('consultation:admission_requested', { consultation: enriched, timestamp: new Date() });
      io.emit('consultation:updated', { consultation: enriched, timestamp: new Date() });
    }

    res.json({ success: true, message: 'Admission requested successfully.', data: consultation });
  } catch (error) { next(error); }
};

exports.handoverPrescription = async (req, res, next) => {
  try {
    const consultation = await Consultation.findByPk(req.params.id, {
      include: [{ model: Patient, as: 'patient' }],
    });
    if (!consultation) return res.status(404).json({ success: false, message: 'Consultation not found.' });

    // Update consultation notes and mark as completed
    await consultation.update({
      diagnosis: req.body.diagnosis || consultation.diagnosis,
      doctor_notes: req.body.notes || consultation.doctor_notes,
      chief_complaint: req.body.chief_complaint || consultation.chief_complaint,
      vital_signs: req.body.vital_signs || consultation.vital_signs,
      status: 'completed',
    });

    // Create a pending_encoding prescription for handover
    const prescription = await Prescription.create({
      consultation_id: consultation.id,
      admission_id: consultation.admission_id || null,
      patient_id: consultation.patient_id,
      doctor_id: req.user.id,
      type: 'in_hospital',
      status: 'pending_encoding',
      notes: req.body.notes, // Pass doctor's notes to the prescription draft
    });

    await notifyInfoDesk({
      type: 'alert',
      title: 'Prescription Handover',
      message: `Dr. has handed over an inpatient prescription for ${consultation.patient?.first_name || 'a patient'} ${consultation.patient?.last_name || ''}. Ready for encoding.`,
      priority: 'high',
      related_prescription_id: prescription.id,
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'prescription_handover',
      entity_type: 'prescription',
      entity_id: prescription.id,
      details: { consultation_id: consultation.id },
      ip_address: req.ip,
    });

    res.json({ success: true, message: 'Prescription handed over to Information Desk successfully.', data: prescription });
  } catch (error) { next(error); }
};

exports.completeInpatient = async (req, res, next) => {
  try {
    const consultation = await Consultation.findByPk(req.params.id, {
      include: [{ model: Patient, as: 'patient' }],
    });
    if (!consultation) return res.status(404).json({ success: false, message: 'Consultation not found.' });

    const {
      admitting_diagnosis,
      diagnosis,
      treatment_plan,
      progress_notes,
      doctor_notes,
      vital_signs,
      chief_complaint,
      history_physical_exam,
      review_of_system,
      doctor_orders,
      next_consultation_date,
      handover
    } = req.body;

    const resolvedAdmittingDiagnosis = admitting_diagnosis || diagnosis || consultation.admitting_diagnosis || consultation.diagnosis;

    await consultation.update({
      admitting_diagnosis: resolvedAdmittingDiagnosis,
      diagnosis: diagnosis || resolvedAdmittingDiagnosis,
      treatment_plan: treatment_plan !== undefined ? treatment_plan : consultation.treatment_plan,
      progress_notes: progress_notes !== undefined ? progress_notes : consultation.progress_notes,
      doctor_notes: doctor_notes !== undefined ? doctor_notes : consultation.doctor_notes,
      vital_signs: vital_signs !== undefined ? vital_signs : consultation.vital_signs,
      chief_complaint: chief_complaint !== undefined ? chief_complaint : consultation.chief_complaint,
      history_physical_exam: history_physical_exam !== undefined ? history_physical_exam : consultation.history_physical_exam,
      review_of_system: review_of_system !== undefined ? review_of_system : consultation.review_of_system,
      doctor_orders: doctor_orders !== undefined ? doctor_orders : consultation.doctor_orders,
      next_consultation_date: next_consultation_date || null,
      status: 'completed',
    });

    // Sync to admission
    if (consultation.admission_id) {
      const admission = await Admission.findByPk(consultation.admission_id);
      if (admission) {
        await admission.update({
          diagnosis: resolvedAdmittingDiagnosis || admission.diagnosis,
          treatment_plan: treatment_plan !== undefined ? treatment_plan : admission.treatment_plan,
          progress_notes: progress_notes !== undefined ? progress_notes : admission.progress_notes,
          notes: doctor_notes !== undefined ? doctor_notes : admission.notes
        });

        // If next_consultation_date is specified and admission is active, schedule the next ward round consultation
        if (next_consultation_date && admission.status === 'admitted') {
          await Consultation.create({
            patient_id: consultation.patient_id,
            doctor_id: consultation.doctor_id,
            admission_id: consultation.admission_id,
            referring_doctor_id: consultation.referring_doctor_id || null,
            consultation_type: 'inpatient_followup',
            admitting_diagnosis: resolvedAdmittingDiagnosis,
            diagnosis: diagnosis || resolvedAdmittingDiagnosis,
            treatment_plan: treatment_plan !== undefined ? treatment_plan : consultation.treatment_plan,
            progress_notes: progress_notes !== undefined ? progress_notes : consultation.progress_notes,
            chief_complaint: chief_complaint !== undefined ? chief_complaint : consultation.chief_complaint,
            vital_signs: vital_signs !== undefined ? vital_signs : consultation.vital_signs,
            scheduled_time: next_consultation_date,
            status: 'waiting',
            notes: `Scheduled ward round on ${new Date(next_consultation_date).toLocaleDateString()}`
          });
        }
      }
    }

    if (handover === true) {
      const handRx = await Prescription.create({
        consultation_id: consultation.id,
        admission_id: consultation.admission_id || null,
        patient_id: consultation.patient_id,
        doctor_id: req.user.id,
        type: 'in_hospital',
        status: 'pending_encoding',
        notes: doctor_notes || treatment_plan || 'In-hospital medication orders',
      });
      await notifyInfoDesk({
        type: 'alert',
        title: 'Inpatient Orders Handover',
        message: `Dr. has handed over inpatient medication orders for ${consultation.patient?.first_name || 'a patient'} ${consultation.patient?.last_name || ''}.`,
        priority: 'high',
        related_prescription_id: handRx.id,
      });
    }

    await AuditLog.create({
      user_id: req.user.id,
      action: 'inpatient_consultation_completed',
      entity_type: 'consultation',
      entity_id: consultation.id,
      details: { patient_id: consultation.patient_id, admission_id: consultation.admission_id },
      ip_address: req.ip,
    });

    res.json({ success: true, message: 'Inpatient consultation completed successfully.', data: consultation });
  } catch (error) { next(error); }
};

