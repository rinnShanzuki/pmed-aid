const { body, param } = require('express-validator');

const NAME_REGEX = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s'.,-]{1,79}$/;
const ROOM_REGEX = /^[A-Za-z0-9][A-Za-z0-9\s\-_./]{0,29}$/;
const PHONE_CHARS_REGEX = /^[0-9+\-\s()]+$/;
const VALID_STAFF_ROLES = ['admin', 'info_desk', 'doctor', 'nurse', 'pharmacy'];
const VALID_DOCTOR_DEPARTMENTS = ['Inpatient / Admission', 'Admission', 'Inpatient'];
const VALID_NURSE_POSITIONS = ['Charge Nurse', 'Medication Nurse', 'Nurse Attendant', 'Nursing Attendant'];

function validateDobString(value) {
  if (!value) throw new Error('Date of birth is required');

  let parsed = null;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) {
    const [m, d, y] = value.split('/');
    parsed = new Date(`${y}-${m}-${d}T00:00:00`);
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    parsed = new Date(`${value}T00:00:00`);
  } else {
    throw new Error('Date must be in MM/DD/YYYY or YYYY-MM-DD format');
  }

  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid date of birth');
  }

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  if (parsed > endOfToday) {
    throw new Error('Date of birth cannot be in the future');
  }
  if (parsed.getFullYear() < 1900) {
    throw new Error('Date of birth year must be 1900 or later');
  }
  return true;
}

function validatePhoneString(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') return true;
  if (!PHONE_CHARS_REGEX.test(trimmed)) {
    throw new Error('Contact number may only contain digits, spaces, +, -, and parentheses');
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    throw new Error('Contact number must contain between 7 and 15 digits');
  }
  return true;
}

function validateDosageString(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) throw new Error('Dosage is required');
  if (!/\d/.test(trimmed)) {
    throw new Error('Dosage must include a numeric amount (e.g. 500 mg)');
  }
  const leadingNum = trimmed.match(/^(-?\d+(?:\.\d+)?)/);
  if (leadingNum && parseFloat(leadingNum[1]) <= 0) {
    throw new Error('Dosage must be greater than 0');
  }
  return true;
}

function validateDurationString(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) throw new Error('Duration is required');
  const num = parseInt(trimmed, 10);
  if (Number.isNaN(num) || num < 1 || num > 365) {
    throw new Error('Duration must specify a positive number between 1 and 365 (e.g. 7 Days)');
  }
  return true;
}

// ==========================================
// Auth & Staff User Validators
// ==========================================
const registerValidator = [
  body('email').trim().isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('first_name').trim().matches(NAME_REGEX).withMessage('First name must be 2–80 letters'),
  body('last_name').trim().matches(NAME_REGEX).withMessage('Last name must be 2–80 letters'),
  body('role').isIn(VALID_STAFF_ROLES).withMessage('Valid role is required'),
];

const { parseNurseRoles } = require('../middlewares/chargeNurseGuard');

function validateStaffPositionValue(value) {
  const parts = String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return true;
  const parsed = parseNurseRoles(parts);
  if (parsed.length !== parts.length && parts.some((p) => !VALID_NURSE_POSITIONS.includes(p))) {
    throw new Error('Nurse position(s) must be Medication Nurse, Nurse Attendant, and/or Charge Nurse');
  }
  return true;
}

const staffUserCreateValidator = [
  body('first_name').trim().matches(NAME_REGEX).withMessage('First name must contain 2–80 letters only'),
  body('last_name').trim().matches(NAME_REGEX).withMessage('Last name must contain 2–80 letters only'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Valid email is required')
    .custom((value) => {
      if (!String(value).toLowerCase().endsWith('@pmed-aid.com')) {
        throw new Error('Staff email must end with @pmed-aid.com');
      }
      return true;
    }),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').isIn(VALID_STAFF_ROLES).withMessage('Valid role is required'),
  body('department').custom((value, { req }) => {
    if (req.body.role === 'doctor') {
      const trimmed = String(value || '').trim();
      if (!trimmed || !VALID_DOCTOR_DEPARTMENTS.includes(trimmed)) {
        throw new Error('Doctor assignment (Inpatient / Admission) is required');
      }
    }
    return true;
  }),
  body('staff_position').optional({ nullable: true, checkFalsy: true }).custom((value, { req }) => {
    if (req.body.role === 'nurse') return validateStaffPositionValue(value);
    return true;
  }),
  body('is_active').optional().isBoolean().withMessage('is_active must be boolean'),
];

const staffUserUpdateValidator = [
  body('first_name').optional().trim().matches(NAME_REGEX).withMessage('First name must contain 2–80 letters only'),
  body('last_name').optional().trim().matches(NAME_REGEX).withMessage('Last name must contain 2–80 letters only'),
  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Valid email is required')
    .custom((value) => {
      if (!String(value).toLowerCase().endsWith('@pmed-aid.com')) {
        throw new Error('Staff email must end with @pmed-aid.com');
      }
      return true;
    }),
  body('password').optional({ checkFalsy: true }).isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').optional().isIn(VALID_STAFF_ROLES).withMessage('Valid role is required'),
  body('department').optional().custom((value, { req }) => {
    if (req.body.role === 'doctor') {
      const trimmed = String(value || '').trim();
      if (!trimmed || !VALID_DOCTOR_DEPARTMENTS.includes(trimmed)) {
        throw new Error('Doctor assignment (Inpatient / Admission) is required');
      }
    }
    return true;
  }),
  body('staff_position').optional({ nullable: true, checkFalsy: true }).custom((value, { req }) => {
    if (!req.body.role || req.body.role === 'nurse') return validateStaffPositionValue(value);
    return true;
  }),
  body('is_active').optional().isBoolean().withMessage('is_active must be boolean'),
];

const publicRegisterValidator = [
  body('email').trim().isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('first_name').trim().matches(NAME_REGEX).withMessage('First name must contain 2–80 letters only'),
  body('last_name').trim().matches(NAME_REGEX).withMessage('Last name must contain 2–80 letters only'),
];

const loginValidator = [
  body('email').trim().isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
];

const googleAuthValidator = [
  body('google_id').notEmpty().withMessage('Google ID is required'),
  body('email').trim().isEmail().withMessage('Valid email is required'),
  body('first_name').notEmpty().trim().withMessage('First name is required'),
  body('last_name').notEmpty().trim().withMessage('Last name is required'),
];

const qrBindValidator = [
  body('code').notEmpty().withMessage('QR code is required'),
  body('google_id').optional().isString(),
  body('email').trim().isEmail().withMessage('Valid email is required'),
  body('first_name').trim().matches(NAME_REGEX).withMessage('First name must contain 2–80 letters only'),
  body('last_name').trim().matches(NAME_REGEX).withMessage('Last name must contain 2–80 letters only'),
];

// ==========================================
// Patient Validators
// ==========================================
const patientValidator = [
  body('first_name').trim().matches(NAME_REGEX).withMessage('First name must contain 2–80 letters only'),
  body('last_name').trim().matches(NAME_REGEX).withMessage('Last name must contain 2–80 letters only'),
  body('date_of_birth').custom(validateDobString),
  body('age').optional({ nullable: true, checkFalsy: true }).isInt({ min: 0, max: 130 }).withMessage('Age must be between 0 and 130'),
  body('gender').isIn(['male', 'female', 'other']).withMessage('Valid gender is required'),
  body('civil_status').optional({ checkFalsy: true }).isIn(['single', 'married', 'divorced', 'widowed']).withMessage('Valid civil status is required'),
  body('contact_number').optional({ checkFalsy: true }).custom(validatePhoneString),
];

const patientUpdateValidator = [
  body('first_name').optional().trim().matches(NAME_REGEX).withMessage('First name must contain 2–80 letters only'),
  body('last_name').optional().trim().matches(NAME_REGEX).withMessage('Last name must contain 2–80 letters only'),
  body('date_of_birth').optional({ checkFalsy: true }).custom(validateDobString),
  body('age').optional({ nullable: true, checkFalsy: true }).isInt({ min: 0, max: 130 }).withMessage('Age must be between 0 and 130'),
  body('gender').optional().isIn(['male', 'female', 'other']).withMessage('Valid gender is required'),
  body('civil_status').optional({ checkFalsy: true }).isIn(['single', 'married', 'divorced', 'widowed']).withMessage('Valid civil status is required'),
  body('contact_number').optional({ checkFalsy: true }).custom(validatePhoneString),
];

// ==========================================
// Room Validators
// ==========================================
const ROOM_TYPES = [
  'ward', 'female_ward', 'male_ward', 'philhealth_ward',
  'pedia_ward', 'isolation', 'mangyan_ward', 'semi_private', 'private'
];

const roomValidator = [
  body('room_number').trim().matches(ROOM_REGEX).withMessage('Room number / code must be 1–30 valid characters'),
  body('room_type').optional().isIn(ROOM_TYPES).withMessage('Valid room type is required'),
  body('capacity').optional().isInt({ min: 0, max: 100 }).withMessage('Capacity must be a valid whole number'),
  body('is_flexible').optional().isBoolean().withMessage('is_flexible must be boolean'),
];

const roomUpdateValidator = [
  body('room_number').optional().trim().matches(ROOM_REGEX).withMessage('Room number / code must be 1–30 valid characters'),
  body('room_type').optional().isIn(ROOM_TYPES).withMessage('Valid room type is required'),
  body('is_occupied').optional().isBoolean().withMessage('is_occupied must be boolean'),
  body('is_active').optional().isBoolean().withMessage('is_active must be boolean'),
];

// ==========================================
// Medication & Pharmacy Validators
// ==========================================
const medicationValidator = [
  body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Medication name must be at least 2 characters'),
  body('stock').optional().isInt({ min: 0, max: 1000000 }).withMessage('Stock must be a non-negative whole number'),
  body('unit_price').optional({ nullable: true, checkFalsy: true }).isFloat({ min: 0, max: 1000000 }).withMessage('Unit price must be 0 or greater'),
  body('status').optional().isIn(['active', 'inactive', 'out_of_stock']).withMessage('Valid status is required'),
];

const medicationUpdateValidator = [
  body('name').optional().trim().isLength({ min: 2, max: 150 }).withMessage('Medication name must be at least 2 characters'),
  body('stock').optional().isInt({ min: 0, max: 1000000 }).withMessage('Stock must be a non-negative whole number'),
  body('unit_price').optional({ nullable: true, checkFalsy: true }).isFloat({ min: 0, max: 1000000 }).withMessage('Unit price must be 0 or greater'),
  body('status').optional().isIn(['active', 'inactive', 'out_of_stock']).withMessage('Valid status is required'),
];

const restockValidator = [
  body('quantity').isInt({ min: 1, max: 100000 }).withMessage('Restock quantity must be a whole number between 1 and 100000'),
];

const dispenseValidator = [
  body('prescription_item_id').isInt({ min: 1 }).withMessage('Valid prescription item ID is required'),
  body('medication_id').isInt({ min: 1 }).withMessage('Valid medication ID is required'),
  body('quantity').isInt({ min: 1, max: 10000 }).withMessage('Dispense quantity must be a whole number between 1 and 10000'),
];

// ==========================================
// Settings Validator
// ==========================================
const SETTING_INT_BOUNDS = {
  reminder_before_minutes: [5, 120],
  session_timeout_minutes: [5, 1440],
  password_min_length: [6, 32],
  max_login_attempts: [1, 20],
  qr_expiry_days: [1, 365],
  qr_binding_limit: [1, 10],
};

const settingsValidator = [
  body('settings')
    .isArray({ min: 1 })
    .withMessage('Settings array is required')
    .custom((items) => {
      for (const item of items) {
        if (!item || typeof item.key !== 'string' || !item.key.trim()) {
          throw new Error('Each setting must have a valid key');
        }
        const bounds = SETTING_INT_BOUNDS[item.key];
        if (bounds) {
          const num = Number(item.value);
          if (!Number.isInteger(num) || num < bounds[0] || num > bounds[1]) {
            throw new Error(`${item.key} must be a whole number between ${bounds[0]} and ${bounds[1]}`);
          }
        }
      }
      return true;
    }),
];

// ==========================================
// Admission Validators
// ==========================================
const admissionValidator = [
  body('patient_id').isInt().withMessage('Valid patient ID is required'),
  body('room_id').custom((val, { req }) => {
    if (['observation', 'refused'].includes(req.body.status)) return true;
    if (!val || Number.isNaN(Number(val))) throw new Error('Valid room ID is required');
    return true;
  }),
  body('bed_id').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Valid bed ID is required'),
  body('attending_doctor_id').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Valid doctor ID is required'),
];

const roomTransferValidator = [
  body('to_room_id').isInt().withMessage('Valid destination room ID is required'),
  body('to_bed_id').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Valid destination bed ID is required'),
  body('reason').trim().isLength({ min: 2, max: 500 }).withMessage('Reason for room transfer is required'),
];

const externalTransferValidator = [
  body('destination_hospital').trim().isLength({ min: 2, max: 200 }).withMessage('Destination hospital is required'),
  body('referral_reason').trim().isLength({ min: 2, max: 1000 }).withMessage('Referral reason is required'),
  body('approving_doctor_id').optional({ nullable: true }).isInt().withMessage('Valid approving doctor ID is required'),
];

const doctorScheduleValidator = [
  body('schedule_date').optional().isISO8601().withMessage('Valid schedule_date (YYYY-MM-DD) is required'),
  body('start_date').optional().isISO8601().withMessage('Valid start_date (YYYY-MM-DD) is required'),
  body('end_date').optional().isISO8601().withMessage('Valid end_date (YYYY-MM-DD) is required'),
  body('shift_type').optional().isIn(['24_hour', 'day', 'night']).withMessage('Valid shift_type is required'),
];

const doctorScheduleStatusValidator = [
  body('status').isIn(['active', 'scheduled']).withMessage('Status must be active or scheduled'),
];

function validateDutyRolesSelection(value, { req }, required = true) {
  const arr = req.body.duty_roles;
  const single = req.body.duty_role;
  if (Array.isArray(arr)) {
    if (arr.length === 0) throw new Error('Select at least one shift role');
    if (arr.some((r) => !VALID_NURSE_POSITIONS.includes(r))) {
      throw new Error('Each shift role must be Medication Nurse, Nurse Attendant, or Charge Nurse');
    }
    return true;
  }
  if (single) {
    if (!VALID_NURSE_POSITIONS.includes(single)) {
      throw new Error('Duty role must be Medication Nurse, Nurse Attendant, or Charge Nurse');
    }
    return true;
  }
  if (required) {
    throw new Error('Select at least one shift role (Medication Nurse, Nurse Attendant, or Charge Nurse)');
  }
  return true;
}

const nurseScheduleValidator = [
  body('schedule_date').optional().isISO8601().withMessage('Valid schedule_date (YYYY-MM-DD) is required'),
  body('start_date').optional().isISO8601().withMessage('Valid start_date (YYYY-MM-DD) is required'),
  body('end_date').optional().isISO8601().withMessage('Valid end_date (YYYY-MM-DD) is required'),
  body('shift').optional().isIn(['morning', 'afternoon', 'night']).withMessage('Shift must be morning, afternoon, or night'),
  body('duty_roles').custom((val, meta) => validateDutyRolesSelection(val, meta, true)),
];

const nurseScheduleActivateValidator = [
  body('shift').optional().isIn(['morning', 'afternoon', 'night']).withMessage('Shift must be morning, afternoon, or night'),
  body('duty_roles').custom((val, meta) => validateDutyRolesSelection(val, meta, true)),
  body('notes').optional({ nullable: true }).isString().isLength({ max: 255 }),
];

const nurseScheduleStatusValidator = [
  body('status').isIn(['active', 'scheduled']).withMessage('Status must be active or scheduled'),
  body('duty_roles').optional().custom((val, meta) => validateDutyRolesSelection(val, meta, false)),
];

const doctorRelieverValidator = [
  body('reliever_doctor_id').isInt().withMessage('Valid reliever doctor ID is required'),
];

const nursingActivityValidator = [
  body('admission_id').isInt().withMessage('Valid admission ID is required'),
  body('activity_type').isIn([
    'oral_medication', 'antibiotic_injection', 'iv_fluid_start', 'iv_fluid_replace',
    'vital_signs', 'dar_note', 'lab_specimen', 'order_carryout', 'basket_refill_check', 'shift_endorsement'
  ]).withMessage('Valid nursing activity type is required'),
  body('staff_role_context').optional().isIn(['charge_nurse', 'medication_nurse', 'nursing_attendant', 'doctor', 'other']),
  body('shift').optional().isIn(['morning', 'afternoon', 'night']),
];

// ==========================================
// Prescription Validators
// ==========================================
const prescriptionValidator = [
  body('admission_id').optional({ nullable: true }).isInt().withMessage('Valid admission ID is required'),
  body('consultation_id').optional({ nullable: true }).isInt().withMessage('Valid consultation ID is required'),
  body('patient_id').isInt().withMessage('Valid patient ID is required'),
  body('type').optional().isIn(['in_hospital', 'discharge']).withMessage('Valid type is required'),
  body('items').isArray({ min: 1 }).withMessage('At least one medication item is required'),
  body('items.*.medication_name').trim().isLength({ min: 2 }).withMessage('Medication name must be at least 2 characters'),
  body('items.*.dosage').custom(validateDosageString),
  body('items.*.frequency').isInt({ min: 1, max: 24 }).withMessage('Frequency must be a whole number between 1 and 24'),
  body('items.*.interval_hours').optional({ nullable: true, checkFalsy: true }).isFloat({ min: 0.5, max: 168 }).withMessage('Interval hours must be between 0.5 and 168'),
  body('items.*.duration').custom(validateDurationString),
];

const prescriptionItemsValidator = [
  body('items').isArray({ min: 1 }).withMessage('At least one medication item is required'),
  body('items.*.medication_name').trim().isLength({ min: 2 }).withMessage('Medication name must be at least 2 characters'),
  body('items.*.dosage').custom(validateDosageString),
  body('items.*.frequency').isInt({ min: 1, max: 24 }).withMessage('Frequency must be a whole number between 1 and 24'),
  body('items.*.interval_hours').optional({ nullable: true, checkFalsy: true }).isFloat({ min: 0.5, max: 168 }).withMessage('Interval hours must be between 0.5 and 168'),
  body('items.*.duration').optional({ checkFalsy: true }).custom(validateDurationString),
];

const prescriptionItemValidator = [
  body('medication_name').trim().isLength({ min: 2 }).withMessage('Medication name must be at least 2 characters'),
  body('dosage').custom(validateDosageString),
  body('frequency').isInt({ min: 1, max: 24 }).withMessage('Frequency must be a whole number between 1 and 24'),
  body('interval_hours').optional({ nullable: true, checkFalsy: true }).isFloat({ min: 0.5, max: 168 }).withMessage('Interval hours must be between 0.5 and 168'),
  body('duration').custom(validateDurationString),
];

// ==========================================
// QR Code Validators
// ==========================================
const qrGenerateValidator = [
  body('patient_id').isInt().withMessage('Valid patient ID is required'),
  body('admission_id').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Valid admission ID is required'),
  body('prescription_id').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Valid prescription ID is required'),
  body('type').isIn(['in_hospital', 'discharge']).withMessage('Valid QR type is required'),
];

const qrScanValidator = [
  body('code').notEmpty().withMessage('QR code is required'),
];

// ==========================================
// Patient Assistant Validators
// ==========================================
const assistantChatValidator = [
  body('message')
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage('Please enter a message between 1 and 1000 characters'),
];

// ==========================================
// Param Validators
// ==========================================
const idParam = [
  param('id').isInt().withMessage('Valid ID is required'),
];

const patientIdParam = [
  param('patientId').isInt().withMessage('Valid patient ID is required'),
];

const nurseAssignmentValidator = [
  body('assigned_nurse_id').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Valid nurse ID is required'),
];

const shiftSignOffValidator = [
  body('shift').optional().isIn(['morning', 'afternoon', 'night']).withMessage('Valid shift is required'),
  body('notes').optional({ nullable: true }).isString().isLength({ max: 1000 }),
];

module.exports = {
  registerValidator,
  staffUserCreateValidator,
  staffUserUpdateValidator,
  publicRegisterValidator,
  loginValidator,
  googleAuthValidator,
  qrBindValidator,
  patientValidator,
  patientUpdateValidator,
  roomValidator,
  roomUpdateValidator,
  medicationValidator,
  medicationUpdateValidator,
  restockValidator,
  dispenseValidator,
  settingsValidator,
  admissionValidator,
  roomTransferValidator,
  externalTransferValidator,
  doctorScheduleValidator,
  doctorScheduleStatusValidator,
  doctorRelieverValidator,
  nurseScheduleValidator,
  nurseScheduleActivateValidator,
  nurseScheduleStatusValidator,
  nursingActivityValidator,
  nurseAssignmentValidator,
  shiftSignOffValidator,
  prescriptionValidator,
  prescriptionItemsValidator,
  prescriptionItemValidator,
  qrGenerateValidator,
  qrScanValidator,
  assistantChatValidator,
  idParam,
  patientIdParam,
};
