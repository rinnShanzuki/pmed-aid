const express = require('express');
const router = express.Router();

// Controllers
const authController = require('../controllers/authController');
const userController = require('../controllers/userController');
const patientController = require('../controllers/patientController');
const roomController = require('../controllers/roomController');
const admissionController = require('../controllers/admissionController');
const prescriptionController = require('../controllers/prescriptionController');
const scheduleController = require('../controllers/scheduleController');
const qrCodeController = require('../controllers/qrCodeController');
const dashboardController = require('../controllers/dashboardController');
const notificationController = require('../controllers/notificationController');
const analyticsController = require('../controllers/analyticsController');
const adminController = require('../controllers/adminController');
const medicationController = require('../controllers/medicationController');
const billingController = require('../controllers/billingController');
const infoDeskController = require('../controllers/infoDeskController');
const qrController = require('../controllers/qrController');
const assistantController = require('../controllers/assistantController');
const transferController = require('../controllers/transferController');
const doctorScheduleController = require('../controllers/doctorScheduleController');
const nurseScheduleController = require('../controllers/nurseScheduleController');
const nursingActivityController = require('../controllers/nursingActivityController');

// Routes
const consultationsRoutes = require('./consultations');

// Middleware & Validators
const auth = require('../middlewares/auth');
const roleGuard = require('../middlewares/roleGuard');
const { requireChargeNurseForNurses } = require('../middlewares/chargeNurseGuard');
const {
  registerValidator, staffUserCreateValidator, staffUserUpdateValidator,
  publicRegisterValidator, loginValidator, googleAuthValidator, qrBindValidator,
  patientValidator, patientUpdateValidator, roomValidator, roomUpdateValidator,
  medicationValidator, medicationUpdateValidator, restockValidator, dispenseValidator,
  settingsValidator, admissionValidator,
  roomTransferValidator, externalTransferValidator,
  doctorScheduleValidator, doctorScheduleStatusValidator, doctorRelieverValidator, nursingActivityValidator,
  nurseScheduleValidator, nurseScheduleActivateValidator, nurseScheduleStatusValidator,
  nurseAssignmentValidator, shiftSignOffValidator,
  prescriptionValidator, prescriptionItemsValidator, prescriptionItemValidator,
  qrGenerateValidator, qrScanValidator, assistantChatValidator,
  idParam, patientIdParam,
} = require('../utils/validators');

// ============================================================
// Welcome
// ============================================================
router.get('/', (req, res) => {
  res.json({ message: 'Welcome to the PMED-AID API', version: '1.0.0' });
});

// ============================================================
// AUTH  —  /api/auth
// ============================================================
router.post('/auth/login', loginValidator, authController.login);
router.post('/auth/google', googleAuthValidator, authController.googleAuth);
router.post('/auth/qr-bind', qrBindValidator, authController.qrBind);
router.post('/auth/register', auth, roleGuard(['admin']), registerValidator, authController.register);
router.post('/auth/public-register', publicRegisterValidator, authController.publicRegister);
router.get('/auth/me', auth, authController.getMe);
router.post('/auth/logout', auth, authController.logout);

// ============================================================
// USERS  —  /api/users  (admin only)
// ============================================================
router.post('/users', auth, roleGuard(['admin']), staffUserCreateValidator, userController.createUser);
router.get('/users', auth, roleGuard(['admin', 'info_desk']), userController.getAll);
router.get('/users/:id', auth, roleGuard(['admin']), idParam, userController.getById);
router.put('/users/:id', auth, roleGuard(['admin']), idParam, staffUserUpdateValidator, userController.update);
router.delete('/users/:id', auth, roleGuard(['admin']), idParam, userController.delete);

// ============================================================
// ADMIN  —  /api/admin  (admin only)
// ============================================================
router.get('/admin/dashboard', auth, roleGuard(['admin', 'doctor', 'info_desk']), adminController.getDashboardStats);
router.get('/doctor/dashboard-stats', auth, roleGuard(['doctor', 'admin']), adminController.getDashboardStats);
router.get('/admin/settings', auth, roleGuard(['admin']), adminController.getSettings);
router.put('/admin/settings', auth, roleGuard(['admin']), settingsValidator, adminController.updateSettings);
router.get('/admin/audit-logs', auth, roleGuard(['admin']), adminController.getAuditLogs);

// ============================================================
// MEDICATIONS  —  /api/medications
// ============================================================
router.get('/medications', auth, medicationController.getAll);
router.get('/medications/:id', auth, idParam, medicationController.getById);
router.post('/medications', auth, roleGuard(['pharmacy']), medicationValidator, medicationController.create);
router.put('/medications/:id', auth, roleGuard(['pharmacy']), idParam, medicationUpdateValidator, medicationController.update);
router.delete('/medications/:id', auth, roleGuard(['pharmacy']), idParam, medicationController.delete);

// ============================================================
// BILLING  —  /api/billing & /api/bills  (admin & info_desk)
// ============================================================
router.get('/billing', auth, roleGuard(['admin', 'info_desk']), billingController.getAll);
router.get('/bills', auth, roleGuard(['admin', 'info_desk']), billingController.getAll);
router.post('/billing/generate', auth, roleGuard(['admin', 'info_desk']), billingController.generateBill);
router.post('/bills/generate', auth, roleGuard(['admin', 'info_desk']), billingController.generateBill);
router.get('/billing/:id', auth, roleGuard(['admin', 'info_desk']), idParam, billingController.getById);
router.get('/bills/:id', auth, roleGuard(['admin', 'info_desk']), idParam, billingController.getById);
router.patch('/billing/:id/status', auth, roleGuard(['admin', 'info_desk']), idParam, billingController.updateStatus);
router.patch('/bills/:id/status', auth, roleGuard(['admin', 'info_desk']), idParam, billingController.updateStatus);

// ============================================================
// INFO DESK  —  /api/info-desk
// ============================================================
router.get('/info-desk/dashboard', auth, roleGuard(['info_desk', 'admin']), infoDeskController.getDashboardStats);
router.get('/info-desk/medication-dashboard', auth, roleGuard(['info_desk', 'admin']), infoDeskController.getMedicationDashboard);
router.get('/info-desk/pending-discharges', auth, roleGuard(['info_desk', 'admin']), infoDeskController.getPendingDischarges);
router.post('/info-desk/discharges/:id/confirm', auth, roleGuard(['info_desk', 'admin']), idParam, infoDeskController.confirmDischarge);
router.get('/info-desk/patients/:patientId/discharge-qr', auth, roleGuard(['info_desk', 'admin']), patientIdParam, infoDeskController.getDischargeQrCodes);
router.get('/info-desk/patients/:patientId/discharge-prescriptions', auth, roleGuard(['info_desk', 'admin']), patientIdParam, infoDeskController.getDischargePrescriptions);
router.get('/info-desk/qr-codes', auth, roleGuard(['info_desk', 'admin']), qrController.getAll);

// ============================================================
// PATIENTS  —  /api/patients
// ============================================================
router.post('/patients', auth, roleGuard(['info_desk', 'admin']), patientValidator, patientController.create);
router.get('/patients', auth, roleGuard(['info_desk', 'doctor', 'nurse', 'admin']), patientController.getAll);
router.get('/patients/me', auth, roleGuard(['patient']), patientController.getMe);
router.get('/patients/:id', auth, roleGuard(['info_desk', 'doctor', 'nurse', 'admin']), idParam, patientController.getById);
router.put('/patients/:id', auth, roleGuard(['info_desk', 'doctor', 'admin']), idParam, patientUpdateValidator, patientController.update);
router.put('/patients/:id/status', auth, roleGuard(['info_desk', 'doctor', 'admin']), idParam, patientController.updateStatus);

// ============================================================
// ROOMS & BEDS  —  /api/rooms
// ============================================================
router.post('/rooms', auth, roleGuard(['admin', 'info_desk']), roomValidator, roomController.create);
router.get('/rooms', auth, roleGuard(['admin', 'info_desk', 'doctor', 'nurse']), roomController.getAll);
router.get('/rooms/available', auth, roleGuard(['info_desk', 'admin', 'nurse']), roomController.getAvailable);
router.get('/rooms/:id', auth, roleGuard(['admin', 'info_desk', 'doctor', 'nurse']), idParam, roomController.getById);
router.put('/rooms/:id', auth, roleGuard(['admin', 'info_desk']), idParam, roomUpdateValidator, roomController.update);
router.delete('/rooms/:id', auth, roleGuard(['admin']), idParam, roomController.delete);
router.post('/rooms/:id/beds', auth, roleGuard(['admin', 'info_desk']), idParam, roomController.addBed);
router.put('/rooms/beds/:bedId', auth, roleGuard(['admin', 'info_desk', 'nurse']), roomController.updateBed);
router.delete('/rooms/beds/:bedId', auth, roleGuard(['admin']), roomController.deleteBed);

// ============================================================
// ADMISSIONS & TRANSFERS  —  /api/admissions & /api/external-transfers
// ============================================================
router.get('/admissions/nursing-staff', auth, roleGuard(['nurse', 'doctor', 'info_desk', 'admin']), admissionController.getNursingStaff);
router.post('/admissions', auth, roleGuard(['info_desk', 'admin', 'doctor', 'nurse']), admissionValidator, admissionController.create);
router.get('/admissions', auth, roleGuard(['info_desk', 'doctor', 'nurse', 'admin']), admissionController.getAll);
router.get('/admissions/:id', auth, roleGuard(['info_desk', 'doctor', 'nurse', 'admin']), idParam, admissionController.getById);
router.put('/admissions/:id', auth, roleGuard(['info_desk', 'doctor', 'admin']), idParam, admissionController.update);
router.put('/admissions/:id/assign-nurse', auth, roleGuard(['nurse', 'info_desk', 'admin']), requireChargeNurseForNurses('assign ward nurses to patients'), idParam, nurseAssignmentValidator, admissionController.assignNurse);
router.post('/admissions/:id/request-discharge', auth, roleGuard(['doctor', 'admin']), idParam, admissionController.requestDischarge);
router.post('/admissions/:id/handover', auth, roleGuard(['doctor', 'admin']), idParam, admissionController.handoverPrescription);
router.post('/admissions/:id/discharge', auth, roleGuard(['info_desk', 'doctor', 'admin']), idParam, admissionController.discharge);

// Internal Room/Bed Transfers (Charge Nurse / Doctor / Info Desk / Admin)
router.post('/admissions/:id/transfer-room', auth, roleGuard(['nurse', 'doctor', 'info_desk', 'admin']), requireChargeNurseForNurses('authorize internal room or bed transfers'), idParam, roomTransferValidator, transferController.transferRoom);
router.get('/admissions/:id/room-transfers', auth, roleGuard(['nurse', 'doctor', 'info_desk', 'admin']), idParam, transferController.getRoomTransfers);
router.get('/transfers/rooms', auth, roleGuard(['nurse', 'doctor', 'info_desk', 'admin']), transferController.getRoomTransfers);

// External Transfers / Referrals (Charge Nurse / Doctor / Info Desk / Admin)
router.post('/admissions/:id/external-transfer', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'admin']), requireChargeNurseForNurses('initiate external hospital transfers'), idParam, externalTransferValidator, transferController.requestExternalTransfer);
router.get('/admissions/:id/external-transfers', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'admin']), idParam, transferController.getExternalTransfers);
router.get('/external-transfers', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'admin']), transferController.getExternalTransfers);
router.post('/external-transfers/:transferId/confirm', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'admin']), requireChargeNurseForNurses('confirm external hospital transfers'), transferController.confirmExternalTransfer);
router.post('/external-transfers/:transferId/cancel', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'admin']), requireChargeNurseForNurses('cancel external hospital transfers'), transferController.cancelExternalTransfer);

// ============================================================
// DAILY DOCTOR SCHEDULES  —  /api/doctor-schedules
// ============================================================
router.get('/doctor-schedules', auth, roleGuard(['admin', 'info_desk', 'doctor', 'nurse']), doctorScheduleController.getAll);
router.get('/doctor-schedules/today', auth, roleGuard(['admin', 'info_desk', 'doctor', 'nurse']), doctorScheduleController.getToday);
router.get('/doctor-schedules/doctors', auth, roleGuard(['admin', 'info_desk', 'doctor', 'nurse']), doctorScheduleController.getDoctors);
// Duty schedule is set and activated by each doctor in the Doctor portal. Admin / Info Desk are view-only.
router.post('/doctor-schedules', auth, roleGuard(['doctor']), doctorScheduleValidator, doctorScheduleController.upsert);
router.post('/doctor-schedules/activate-today', auth, roleGuard(['doctor']), doctorScheduleController.activateToday);
router.put('/doctor-schedules/:id/status', auth, roleGuard(['doctor']), idParam, doctorScheduleStatusValidator, doctorScheduleController.updateStatus);
router.put('/doctor-schedules/:id/reliever', auth, roleGuard(['doctor']), idParam, doctorRelieverValidator, doctorScheduleController.assignReliever);
router.delete('/doctor-schedules/:id', auth, roleGuard(['doctor']), idParam, doctorScheduleController.remove);

// ============================================================
// DAILY NURSE SCHEDULES & SHIFT DUTY ACTIVATION  —  /api/nurse-schedules
// ============================================================
router.get('/nurse-schedules', auth, roleGuard(['admin', 'info_desk', 'doctor', 'nurse']), nurseScheduleController.getAll);
router.get('/nurse-schedules/today', auth, roleGuard(['admin', 'info_desk', 'doctor', 'nurse']), nurseScheduleController.getToday);
// Nurses set and activate their own shift + role (Medication Nurse | Nurse Attendant | Charge Nurse).
router.post('/nurse-schedules', auth, roleGuard(['nurse']), nurseScheduleValidator, nurseScheduleController.upsert);
router.post('/nurse-schedules/activate-today', auth, roleGuard(['nurse']), nurseScheduleActivateValidator, nurseScheduleController.activateToday);
router.put('/nurse-schedules/:id/status', auth, roleGuard(['nurse']), idParam, nurseScheduleStatusValidator, nurseScheduleController.updateStatus);
router.delete('/nurse-schedules/:id', auth, roleGuard(['nurse']), idParam, nurseScheduleController.remove);

// ============================================================
// NURSING ACTIVITIES & SHIFT ENDORSEMENT  —  /api/nursing-activities
// ============================================================
router.get('/nursing-activities', auth, roleGuard(['nurse', 'doctor', 'info_desk', 'admin']), nursingActivityController.getAll);
router.post('/nursing-activities', auth, roleGuard(['nurse', 'doctor', 'admin']), nursingActivityValidator, nursingActivityController.create);
router.get('/nursing-activities/shift-endorsement', auth, roleGuard(['nurse', 'doctor', 'info_desk', 'admin']), nursingActivityController.getShiftEndorsement);
router.post('/nursing-activities/shift-endorsement/sign-off', auth, roleGuard(['nurse', 'doctor', 'admin']), requireChargeNurseForNurses('sign off the ward shift endorsement'), shiftSignOffValidator, nursingActivityController.signOffShiftEndorsement);

// ============================================================
// PRESCRIPTIONS  —  /api/prescriptions
// ============================================================
router.use('/consultations', consultationsRoutes);
router.post('/prescriptions', auth, roleGuard(['doctor', 'info_desk', 'admin']), prescriptionValidator, prescriptionController.create);
router.get('/prescriptions', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'patient', 'admin', 'pharmacy']), prescriptionController.getAll);
router.get('/prescriptions/:id', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'patient', 'admin', 'pharmacy']), idParam, prescriptionController.getById);
router.put('/prescriptions/:id', auth, roleGuard(['doctor', 'info_desk', 'admin']), idParam, prescriptionController.update);
router.post('/prescriptions/:id/items', auth, roleGuard(['doctor', 'info_desk', 'admin']), idParam, prescriptionItemsValidator, prescriptionController.addItems);
router.put('/prescriptions/items/:id', auth, roleGuard(['doctor', 'info_desk', 'admin']), idParam, prescriptionItemValidator, prescriptionController.updateItem);

// ============================================================
// MEDICATION SCHEDULES  —  /api/schedules
// ============================================================
router.get('/schedules', auth, roleGuard(['doctor', 'nurse', 'admin', 'info_desk']), scheduleController.getAll);
router.get('/schedules/patient/:patientId', auth, roleGuard(['doctor', 'nurse', 'patient', 'admin', 'info_desk']), patientIdParam, scheduleController.getByPatient);
router.get('/schedules/:id', auth, roleGuard(['doctor', 'nurse', 'admin', 'info_desk']), idParam, scheduleController.getById);
router.post('/schedules/:id/administer', auth, roleGuard(['nurse', 'admin', 'info_desk']), idParam, scheduleController.administer);
router.post('/schedules/:id/confirm', auth, roleGuard(['patient']), idParam, scheduleController.confirm);
router.post('/schedules/:id/unconfirm', auth, roleGuard(['patient']), idParam, scheduleController.unconfirm);
router.put('/schedules/:id/skip', auth, roleGuard(['doctor', 'nurse', 'admin']), idParam, scheduleController.skip);
router.post('/schedules/auto-intake/run', auth, roleGuard(['doctor', 'nurse', 'admin', 'info_desk']), scheduleController.triggerAutoIntake);

// ============================================================
// QR CODES  —  /api/qr-codes
// ============================================================
router.post('/qr-codes/verify', qrScanValidator, qrCodeController.verify);  // Public
router.post('/qr-codes/generate', auth, roleGuard(['info_desk', 'doctor', 'admin']), qrGenerateValidator, qrCodeController.generate);
router.post('/qr-codes/scan', auth, roleGuard(['nurse', 'doctor', 'admin']), qrScanValidator, qrCodeController.scan);
router.get('/qr-codes/patient/:patientId', auth, roleGuard(['info_desk', 'doctor', 'patient', 'admin']), patientIdParam, qrCodeController.getByPatient);
router.put('/qr-codes/:id/unbind', auth, roleGuard(['admin', 'info_desk']), idParam, qrController.unbind);
router.put('/qr-codes/:id/revoke', auth, roleGuard(['admin', 'info_desk']), idParam, qrController.revoke);

// ============================================================
// DASHBOARD  —  /api/dashboard
// ============================================================
router.get('/dashboard/overview', auth, roleGuard(['admin', 'info_desk', 'doctor', 'nurse']), dashboardController.overview);
router.get('/dashboard/medication-status', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'admin']), dashboardController.medicationStatus);
router.get('/dashboard/alerts', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'admin']), dashboardController.alerts);
router.get('/dashboard/patient/:patientId', auth, roleGuard(['doctor', 'nurse', 'info_desk', 'admin']), patientIdParam, dashboardController.patientTimeline);

// ============================================================
// NOTIFICATIONS  —  /api/notifications
// ============================================================
router.get('/notifications', auth, notificationController.getAll);
router.put('/notifications/read-all', auth, notificationController.markAllRead);
router.put('/notifications/:id/read', auth, idParam, notificationController.markRead);

// ============================================================
// ANALYTICS  —  /api/analytics
// ============================================================
router.get('/analytics/adherence', auth, roleGuard(['admin', 'doctor']), analyticsController.adherence);
router.get('/analytics/medication-trends', auth, roleGuard(['admin', 'doctor']), analyticsController.medicationTrends);
router.get('/analytics/staff-performance', auth, roleGuard(['admin']), analyticsController.staffPerformance);
router.get('/analytics/risk-predictions', auth, roleGuard(['admin', 'doctor', 'nurse', 'info_desk']), analyticsController.riskPredictions);
router.post('/analytics/risk-predictions/retrain', auth, roleGuard(['admin', 'doctor', 'info_desk']), analyticsController.retrainRiskModel);

const pharmacyController = require('../controllers/pharmacyController');

// ============================================================
// PHARMACY  —  /api/pharmacy
// ============================================================
router.get('/pharmacy/inventory', auth, roleGuard(['pharmacy', 'admin']), pharmacyController.getInventory);
router.get('/pharmacy/pending-pickups', auth, roleGuard(['pharmacy', 'admin']), pharmacyController.getPendingPickups);
router.post('/pharmacy/dispense', auth, roleGuard(['pharmacy']), dispenseValidator, pharmacyController.dispenseMedication);
router.post('/pharmacy/restock/:id', auth, roleGuard(['pharmacy']), idParam, restockValidator, pharmacyController.restockMedication);

// ============================================================
// PATIENT AI ASSISTANT  —  /api/patient/assistant
// ============================================================
router.get('/patient/assistant/overview', auth, roleGuard(['patient']), assistantController.getOverview);
router.post('/patient/assistant/chat', auth, roleGuard(['patient']), assistantChatValidator, assistantController.chat);

module.exports = router;
