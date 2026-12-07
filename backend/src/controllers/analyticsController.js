const { MedicationSchedule, Prescription, PrescriptionItem, MedicationLog, User } = require('../models');
const { fn, col, Op, literal } = require('sequelize');
const { computeAllPatientRisks } = require('../ml/riskScorer');

exports.adherence = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.patient_id) where.patient_id = req.query.patient_id;
    if (req.query.from_date) where.scheduled_time = { ...where.scheduled_time, [Op.gte]: req.query.from_date };
    if (req.query.to_date)   where.scheduled_time = { ...where.scheduled_time, [Op.lte]: req.query.to_date };

    const rows = await MedicationSchedule.findAll({
      where,
      attributes: ['status', [fn('COUNT', col('id')), 'count']],
      group: ['status'],
      raw: true,
    });

    const stats = rows.reduce((acc, r) => { acc[r.status] = parseInt(r.count, 10); return acc; }, {});
    const total = Object.values(stats).reduce((a, b) => a + b, 0);
    const takenCount = (stats.completed || 0) + (stats.administered || 0);
    const nonPending = total - (stats.pending || 0);
    const adherenceRate = nonPending > 0
      ? Math.round((takenCount / nonPending) * 1000) / 10
      : 0;

    res.json({
      success: true,
      data: {
        total_doses: total,
        completed:   takenCount,
        administered: stats.administered || 0,
        missed:      stats.missed    || 0,
        skipped:     stats.skipped   || 0,
        pending:     stats.pending   || 0,
        adherence_rate: adherenceRate,
      },
    });
  } catch (error) { next(error); }
};

exports.medicationTrends = async (req, res, next) => {
  try {
    const prescriptionWhere = {};
    if (req.query.from_date) prescriptionWhere.created_at = { [Op.gte]: req.query.from_date };
    if (req.query.to_date)   prescriptionWhere.created_at = { ...prescriptionWhere.created_at, [Op.lte]: req.query.to_date };

    const trends = await PrescriptionItem.findAll({
      attributes: [
        'medication_name',
        [fn('COUNT', literal('DISTINCT `prescription`.`id`')), 'prescription_count'],
        [fn('COUNT', col('PrescriptionItem.id')), 'item_count'],
      ],
      include: [{
        model: Prescription,
        as: 'prescription',
        where: prescriptionWhere,
        attributes: [],
      }],
      group: ['medication_name'],
      order: [[literal('prescription_count'), 'DESC']],
      limit: parseInt(req.query.limit) || 20,
      subQuery: false,
    });

    res.json({ success: true, data: trends });
  } catch (error) { next(error); }
};

exports.staffPerformance = async (req, res, next) => {
  try {
    const logWhere = {};
    if (req.query.from_date) logWhere.created_at = { [Op.gte]: req.query.from_date };
    if (req.query.to_date)   logWhere.created_at = { ...logWhere.created_at, [Op.lte]: req.query.to_date };

    const staff = await User.findAll({
      where: { role: ['nurse', 'doctor'] },
      attributes: [
        'id', 'first_name', 'last_name', 'role',
        [fn('COUNT', col('medicationActions.id')), 'total_actions'],
        [fn('SUM', literal("CASE WHEN `medicationActions`.`action` = 'administered' THEN 1 ELSE 0 END")), 'doses_administered'],
        [fn('SUM', literal("CASE WHEN `medicationActions`.`action` = 'skipped' THEN 1 ELSE 0 END")), 'doses_skipped'],
      ],
      include: [{
        model: MedicationLog,
        as: 'medicationActions',
        where: Object.keys(logWhere).length ? logWhere : undefined,
        required: false,
        attributes: [],
      }],
      group: ['User.id'],
      order: [[literal('doses_administered'), 'DESC']],
      subQuery: false,
    });

    res.json({ success: true, data: staff });
  } catch (error) { next(error); }
};

exports.riskPredictions = async (req, res, next) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const result = await computeAllPatientRisks({ forceRefresh });
    let list = result.patients || [];

    if (req.query.scope === 'admitted') {
      list = list.filter((p) => p.isAdmitted);
    } else if (req.query.scope === 'discharged' || req.query.scope === 'outpatient') {
      list = list.filter((p) => !p.isAdmitted);
    }

    if (req.query.tier === 'high_only') {
      list = list.filter((p) => p.riskTier === 'critical' || p.riskTier === 'high');
    } else if (req.query.tier === 'at_risk') {
      list = list.filter((p) => p.riskTier !== 'low');
    }

    const limit = parseInt(req.query.limit, 10) || 15;
    const sliced = limit > 0 ? list.slice(0, limit) : list;

    res.json({
      success: true,
      data: {
        summary: result.summary,
        patients: sliced,
        totalMatched: list.length,
      },
    });
  } catch (error) { next(error); }
};

exports.retrainRiskModel = async (req, res, next) => {
  try {
    const result = await computeAllPatientRisks({ forceRefresh: true });
    res.json({
      success: true,
      message: 'Predictive risk model retrained on latest MedicationLog history.',
      data: {
        summary: result.summary,
        topPatientsCount: result.patients.length,
      },
    });
  } catch (error) { next(error); }
};
