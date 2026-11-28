const { User, Patient, Admission, Consultation, Prescription, PrescriptionItem, MedicationSchedule, MedicationLog, AuditLog, Room } = require('../models');
const { Op, fn, col, literal } = require('sequelize');

exports.getDashboardStats = async (req, res) => {
  try {
    // ── KPI Cards ──
    const totalPatients = await Patient.count();
    const totalConsultations = await Consultation.count();
    const totalAdmissions = await Admission.count();
    const activePatients = await Admission.count({ where: { status: 'admitted' } });
    const totalDoctors = await User.count({ where: { role: 'doctor' } });
    const totalNurses = await User.count({ where: { role: 'nurse' } });
    const totalPrescriptions = await Prescription.count();

    // Adherence Rate: completed / (completed + missed) * 100
    const completedSchedules = await MedicationSchedule.count({ where: { status: 'completed' } });
    const missedSchedules = await MedicationSchedule.count({ where: { status: 'missed' } });
    const pendingSchedules = await MedicationSchedule.count({ where: { status: 'pending' } });
    const totalRelevant = completedSchedules + missedSchedules + pendingSchedules;
    const adherenceRate = totalRelevant > 0
      ? ((completedSchedules / totalRelevant) * 100).toFixed(1)
      : 0;

    // ── Chart 1: Monthly Medication Adherence Trend (last 4 months) ──
    const now = new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const adherenceTrend = [];

    for (let i = 3; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = new Date(d.getFullYear(), d.getMonth(), 1);
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);

      const completed = await MedicationSchedule.count({
        where: { status: 'completed', scheduled_time: { [Op.between]: [start, end] } }
      });
      const missed = await MedicationSchedule.count({
        where: { status: 'missed', scheduled_time: { [Op.between]: [start, end] } }
      });
      const pending = await MedicationSchedule.count({
        where: { status: 'pending', scheduled_time: { [Op.between]: [start, end] } }
      });
      const total = completed + missed + pending;
      const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

      adherenceTrend.push({
        month: monthNames[d.getMonth()],
        rate,
        completed,
        missed,
        pending,
        total
      });
    }

    // ── Chart 2: Medication Status Distribution ──
    const totalSchedules = completedSchedules + missedSchedules + pendingSchedules;
    const medicationDistribution = totalSchedules > 0
      ? [
        { name: 'Completed', value: Math.round((completedSchedules / totalSchedules) * 100) },
        { name: 'Pending', value: Math.round((pendingSchedules / totalSchedules) * 100) },
        { name: 'Missed', value: Math.round((missedSchedules / totalSchedules) * 100) },
      ]
      : [
        { name: 'Completed', value: 78 },
        { name: 'Pending', value: 15 },
        { name: 'Missed', value: 7 },
      ];

    // ── Chart 3: Combined Patient Inflow Trend (OPD Consultations vs. Inpatient Admissions) ──
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Daily (last 7 days)
    const dailyInflow = [];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(today);
      dayStart.setDate(today.getDate() - i);
      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);

      const [admits, consults] = await Promise.all([
        Admission.count({ where: { admission_date: { [Op.between]: [dayStart, dayEnd] } } }),
        Consultation.count({ where: { created_at: { [Op.between]: [dayStart, dayEnd] } } }),
      ]);
      dailyInflow.push({
        label: dayNames[dayStart.getDay()],
        value: admits, // backward compatibility
        admissions: admits,
        consultations: consults,
        total: admits + consults
      });
    }

    // Weekly (last 4 weeks)
    const weeklyInflow = [];
    for (let i = 3; i >= 0; i--) {
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - (i + 1) * 7);
      const weekEnd = new Date(today);
      weekEnd.setDate(today.getDate() - i * 7);
      weekEnd.setHours(23, 59, 59, 999);

      const [admits, consults] = await Promise.all([
        Admission.count({ where: { admission_date: { [Op.between]: [weekStart, weekEnd] } } }),
        Consultation.count({ where: { created_at: { [Op.between]: [weekStart, weekEnd] } } }),
      ]);
      weeklyInflow.push({
        label: `Week ${4 - i}`,
        value: admits, // backward compatibility
        admissions: admits,
        consultations: consults,
        total: admits + consults
      });
    }

    // Monthly (last 6 months)
    const monthlyInflow = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = new Date(d.getFullYear(), d.getMonth(), 1);
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);

      const [admits, consults] = await Promise.all([
        Admission.count({ where: { admission_date: { [Op.between]: [start, end] } } }),
        Consultation.count({ where: { created_at: { [Op.between]: [start, end] } } }),
      ]);
      monthlyInflow.push({
        label: monthNames[d.getMonth()],
        month: monthNames[d.getMonth()],
        value: admits, // backward compatibility
        admissions: admits,
        consultations: consults,
        total: admits + consults
      });
    }

    // ── Chart 4: Top Clinical Diagnoses / Morbidity Trends ──
    const consultsWithDiag = await Consultation.findAll({
      attributes: ['diagnosis'],
      where: { diagnosis: { [Op.ne]: null } }
    });
    const diagMap = {};
    for (const c of consultsWithDiag) {
      let d = (c.diagnosis || '').trim();
      if (!d) continue;
      let cleanLabel = d;
      const upper = d.toUpperCase();
      if (upper.includes('RESPIRATORY') || upper.includes('URTI')) cleanLabel = 'Upper Respiratory Infection';
      else if (upper.includes('PNEUMONIA')) cleanLabel = 'Pneumonia';
      else if (upper.includes('CEREBROVASCULAR') || upper.includes('STROKE') || upper.includes('INFARCT')) cleanLabel = 'Cerebrovascular Disease';
      else if (upper.includes('GASTROENTERITIS') || upper.includes('DEHYDRATION')) cleanLabel = 'Acute Gastroenteritis';
      else if (upper.includes('PARASITISM')) cleanLabel = 'Intestinal Parasitism';
      else if (upper.includes('BRONCHITIS')) cleanLabel = 'Acute Bronchitis';
      else if (upper.includes('DENGUE')) cleanLabel = 'Dengue Fever';
      else if (upper.includes('CARBUNCLE') || upper.includes('SKIN')) cleanLabel = 'Skin & Soft Tissue Infection';
      else if (upper.includes('HYPERTENSION')) cleanLabel = 'Hypertension';
      else if (upper.includes('NEWBORN') || upper.includes('NSD')) cleanLabel = 'Obstetric / Newborn Delivery';
      else cleanLabel = d.length > 28 ? d.slice(0, 28) + '...' : d;

      diagMap[cleanLabel] = (diagMap[cleanLabel] || 0) + 1;
    }
    const totalDiagCount = consultsWithDiag.length || 1;
    const topDiagnoses = Object.entries(diagMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({
        name,
        count,
        percentage: Math.round((count / totalDiagCount) * 100)
      }));

    // ── Chart 5: Top Dispensed Formulary / Medication Velocity ──
    const rxItems = await PrescriptionItem.findAll({ attributes: ['medication_name'] });
    const medMap = {};
    for (const item of rxItems) {
      const m = (item.medication_name || '').trim();
      if (m) medMap[m] = (medMap[m] || 0) + 1;
    }
    const topMedications = Object.entries(medMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    // ── Chart 6: Hospital Bed Occupancy & Ward Capacity ──
    const allRooms = await Room.findAll({
      include: [{ model: Admission, as: 'admissions' }],
      order: [['room_number', 'ASC']]
    });

    const roomTypeLabels = {
      ward: 'General Ward',
      semi_private: 'Semi-Private Room',
      private: 'Private Room',
      icu: 'Intensive Care Unit (ICU)'
    };

    const wardMap = {};
    let totalHospitalBeds = 0;
    let totalOccupiedBeds = 0;

    for (const r of allRooms) {
      const typeKey = r.room_type || 'ward';
      const w = roomTypeLabels[typeKey] || 'General Ward';
      if (!wardMap[w]) {
        wardMap[w] = {
          ward: w,
          type: typeKey,
          totalBeds: 0,
          occupiedBeds: 0,
          totalAdmissions: 0,
          rooms: []
        };
      }
      wardMap[w].totalBeds++;
      totalHospitalBeds++;
      if (r.is_occupied) {
        wardMap[w].occupiedBeds++;
        totalOccupiedBeds++;
      }
      wardMap[w].totalAdmissions += (r.admissions ? r.admissions.length : 0);
      wardMap[w].rooms.push({
        id: r.id,
        room_number: r.room_number,
        room_type: r.room_type,
        is_occupied: r.is_occupied
      });
    }
    const wardOccupancy = Object.values(wardMap).map(w => ({
      ...w,
      availableBeds: w.totalBeds - w.occupiedBeds,
      occupancyRate: w.totalBeds > 0 ? Math.round((w.occupiedBeds / w.totalBeds) * 100) : 0
    }));
    const overallOccupancyRate = totalHospitalBeds > 0
      ? Math.round((totalOccupiedBeds / totalHospitalBeds) * 100)
      : 0;

    // ── Chart 7: Medication Adherence Time-Matrix Heatmap ──
    const allSchedules = await MedicationSchedule.findAll({
      attributes: ['scheduled_time', 'status']
    });
    const heatmapDayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const heatmapTimeSlots = [
      { id: 'morning', label: 'Morning', time: '08:00 AM' },
      { id: 'midday', label: 'Midday', time: '12:00 PM' },
      { id: 'afternoon', label: 'Afternoon', time: '02:00 PM' },
      { id: 'evening', label: 'Evening', time: '06:00 PM' },
      { id: 'night', label: 'Night', time: '08:00 PM' },
    ];

    const adherenceHeatmapDays = heatmapDayNames.map(day => {
      const slots = {};
      heatmapTimeSlots.forEach(slot => {
        slots[slot.id] = { completed: 0, missed: 0, pending: 0, total: 0, rate: 100 };
      });
      return { day, slots };
    });

    const dayIndexMap = { 'Mon': 0, 'Tue': 1, 'Wed': 2, 'Thu': 3, 'Fri': 4, 'Sat': 5, 'Sun': 6 };

    for (const s of allSchedules) {
      if (!s.scheduled_time) continue;
      const dt = new Date(s.scheduled_time);
      const dName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()];
      const dIdx = dayIndexMap[dName];
      if (dIdx === undefined) continue;

      const hr = dt.getHours();
      let slotId = 'morning';
      if (hr >= 6 && hr < 11) slotId = 'morning';
      else if (hr >= 11 && hr < 14) slotId = 'midday';
      else if (hr >= 14 && hr < 17) slotId = 'afternoon';
      else if (hr >= 17 && hr < 20) slotId = 'evening';
      else slotId = 'night';

      const cell = adherenceHeatmapDays[dIdx].slots[slotId];
      cell.total++;
      if (s.status === 'completed') cell.completed++;
      else if (s.status === 'missed') cell.missed++;
      else cell.pending++;
    }

    adherenceHeatmapDays.forEach(row => {
      Object.keys(row.slots).forEach(slotId => {
        const c = row.slots[slotId];
        c.rate = c.total > 0 ? Math.round((c.completed / c.total) * 100) : 100;
      });
    });

    res.json({
      success: true,
      data: {
        totalPatients,
        totalConsultations,
        totalAdmissions,
        activePatients,
        totalDoctors,
        totalNurses,
        totalPrescriptions,
        adherenceRate,
        overallOccupancyRate,
        totalHospitalBeds,
        totalOccupiedBeds,
        adherenceTrend,
        medicationDistribution,
        admissionTrend: {
          daily: dailyInflow,
          weekly: weeklyInflow,
          monthly: monthlyInflow,
        },
        patientInflowTrend: {
          daily: dailyInflow,
          weekly: weeklyInflow,
          monthly: monthlyInflow,
        },
        topDiagnoses,
        topMedications,
        wardOccupancy,
        totalHospitalBeds,
        totalOccupiedBeds,
        overallOccupancyRate,
        adherenceHeatmap: {
          days: adherenceHeatmapDays,
          timeSlots: heatmapTimeSlots,
        },
        analyticsGraphs: {
          admissions: monthlyInflow.map(a => ({ month: a.label, value: a.value })),
          inflow: monthlyInflow,
          adherence: adherenceTrend,
          diagnoses: topDiagnoses,
          medications: topMedications,
          wardOccupancy,
          adherenceHeatmap: {
            days: adherenceHeatmapDays,
            timeSlots: heatmapTimeSlots,
          }
        }
      }
    });
  } catch (error) {
    console.error('Admin Dashboard Error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching dashboard stats.' });
  }
};

exports.getSettings = async (req, res) => {
  try {
    const { Setting } = require('../models');
    const settings = await Setting.findAll();
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch settings.' });
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const { Setting } = require('../models');
    const settingsUpdates = req.body.settings;

    if (!Array.isArray(settingsUpdates)) {
      return res.status(400).json({ success: false, message: 'Invalid format.' });
    }

    for (const item of settingsUpdates) {
      await Setting.upsert({ key: item.key, value: item.value });
    }

    const { notifyAdmin } = require('../utils/notificationHelper');
    await notifyAdmin({
      type: 'system',
      title: 'System Settings Updated',
      message: 'The system configuration has been updated.',
      priority: 'medium'
    });

    res.json({ success: true, message: 'Settings updated successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update settings.' });
  }
};

exports.getAuditLogs = async (req, res) => {
  try {
    const { page = 1, limit = 7, search = '', action = '', entity_type = '', start_date, end_date } = req.query;
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 7;
    const offset = (pageNum - 1) * limitNum;
    const where = {};

    if (action) where.action = action;
    if (entity_type) {
      if (entity_type === 'auth' || entity_type === 'user') {
        where.entity_type = { [Op.in]: ['auth', 'user', 'patient'] };
      } else {
        where.entity_type = entity_type;
      }
    }

    if (start_date || end_date) {
      where.created_at = {};
      if (start_date) where.created_at[Op.gte] = new Date(start_date);
      if (end_date) {
        const end = new Date(end_date);
        end.setHours(23, 59, 59, 999);
        where.created_at[Op.lte] = end;
      }
    }

    if (search) {
      where[Op.or] = [
        { action: { [Op.like]: `%${search}%` } },
        { entity_type: { [Op.like]: `%${search}%` } },
        { ip_address: { [Op.like]: `%${search}%` } },
        { '$user.first_name$': { [Op.like]: `%${search}%` } },
        { '$user.last_name$': { [Op.like]: `%${search}%` } },
        { '$user.email$': { [Op.like]: `%${search}%` } },
      ];
    }

    const { count, rows } = await AuditLog.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'first_name', 'last_name', 'email', 'role']
        }
      ],
      order: [['created_at', 'DESC']],
      limit: limitNum,
      offset
    });

    const totalLogs = await AuditLog.count();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayLogs = await AuditLog.count({
      where: { created_at: { [Op.gte]: today } }
    });

    res.json({
      success: true,
      data: {
        logs: rows,
        total: count,
        page: pageNum,
        totalPages: Math.ceil(count / limitNum),
        summary: {
          totalLogs,
          todayLogs
        }
      }
    });
  } catch (error) {
    console.error('Audit Logs Error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch audit logs.' });
  }
};
