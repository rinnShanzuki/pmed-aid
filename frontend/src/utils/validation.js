const NAME_REGEX = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s'.,-]{1,79}$/;
const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_CHARS_REGEX = /^[0-9+\-\s()]+$/;
const ROOM_REGEX = /^[A-Za-z0-9][A-Za-z0-9\s\-_./]{0,29}$/;

export function validatePersonName(value, label = 'Name') {
  const trimmed = String(value || '').trim();
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length < 2) return `${label} must be at least 2 characters.`;
  if (!NAME_REGEX.test(trimmed)) {
    return `${label} must contain letters only (no numbers or invalid symbols).`;
  }
  return null;
}

export function validateEmail(value, { required = true, requireStaffDomain = false } = {}) {
  const trimmed = String(value || '').trim().toLowerCase();
  if (!trimmed) return required ? 'Email is required.' : null;
  if (!EMAIL_REGEX.test(trimmed)) return 'Please enter a valid email address.';
  if (requireStaffDomain && !trimmed.endsWith('@pmed-aid.com')) {
    return 'Staff email must end with @pmed-aid.com (e.g. maria.santos@pmed-aid.com).';
  }
  return null;
}

export function validatePassword(value, { required = true, minLength = 6 } = {}) {
  const raw = String(value || '');
  if (!raw.trim()) return required ? 'Password is required.' : null;
  if (raw.length < minLength) {
    return `Password must be at least ${minLength} characters.`;
  }
  return null;
}

export function validateDateOfBirth(value, { required = true } = {}) {
  const raw = String(value || '').trim();
  if (!raw) return required ? 'Date of birth is required.' : null;
  const date = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(date.getTime())) return 'Please enter a valid date of birth.';
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (date > today) return 'Date of birth cannot be in the future.';
  if (date.getFullYear() < 1900) return 'Date of birth year must be 1900 or later.';
  return null;
}

export function validateAge(value, { required = false } = {}) {
  if (value === '' || value === null || value === undefined) {
    return required ? 'Age is required.' : null;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0 || num > 130) {
    return 'Age must be a whole number between 0 and 130.';
  }
  return null;
}

export function validatePhoneNumber(value, { required = false } = {}) {
  const trimmed = String(value || '').trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') {
    return required ? 'Contact number is required.' : null;
  }
  if (!PHONE_CHARS_REGEX.test(trimmed)) {
    return 'Contact number may only contain digits, spaces, +, -, and parentheses.';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return 'Contact number must contain between 7 and 15 digits.';
  }
  return null;
}

export function validateRoomNumber(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return 'Room number / code is required.';
  if (!ROOM_REGEX.test(trimmed)) {
    return 'Room code must be 1–30 characters (letters, numbers, spaces, -, _, .).';
  }
  return null;
}

export function validateIntRange(value, label, { min = 0, max = 100000, required = true } = {}) {
  if (value === '' || value === null || value === undefined) {
    return required ? `${label} is required.` : null;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    return `${label} must be a whole number between ${min} and ${max}.`;
  }
  return null;
}

export function validateNumberRange(value, label, { min = 0, max = 100000, required = true } = {}) {
  if (value === '' || value === null || value === undefined) {
    return required ? `${label} is required.` : null;
  }
  const num = Number(value);
  if (Number.isNaN(num) || num < min || num > max) {
    return `${label} must be between ${min} and ${max}.`;
  }
  return null;
}

export function validateMedicationItem(item, { requireDuration = true } = {}) {
  const name = String(item.medication_name || '').trim();
  if (name.length < 2) return 'Medication name must be at least 2 characters.';

  const dosage = String(item.dosage || '').trim();
  if (!dosage) return `Dosage is required for ${name}.`;
  const leadingNum = dosage.match(/^(-?\d+(?:\.\d+)?)/);
  if (leadingNum && parseFloat(leadingNum[1]) <= 0) {
    return `Dosage for ${name} must be greater than 0.`;
  }
  if (!/\d/.test(dosage)) {
    return `Dosage for ${name} must include a valid numeric amount (e.g. 500).`;
  }

  const freqErr = validateIntRange(item.frequency, 'Frequency', { min: 1, max: 24, required: true });
  if (freqErr) return freqErr;

  if (item.interval_hours !== '' && item.interval_hours !== null && item.interval_hours !== undefined) {
    const intErr = validateNumberRange(item.interval_hours, 'Interval hours', { min: 0.5, max: 168, required: false });
    if (intErr) return intErr;
  }

  const durRaw = String(item.duration || '').trim();
  if (requireDuration && !durRaw) {
    return `Duration is required for ${name} (e.g. 7 Days).`;
  }
  if (durRaw) {
    const durNum = parseInt(durRaw, 10);
    if (Number.isNaN(durNum) || durNum < 1 || durNum > 365) {
      return `Duration for ${name} must specify a valid positive number (1–365, e.g. 7 Days).`;
    }
  }

  return null;
}

export function validateVitalSigns(vitals = {}) {
  if (vitals.bp && String(vitals.bp).trim()) {
    const match = String(vitals.bp).trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (!match) return 'Blood Pressure (BP) must follow SYS/DIA format (e.g. 120/80).';
    const sys = parseInt(match[1], 10);
    const dia = parseInt(match[2], 10);
    if (sys < 50 || sys > 260 || dia < 30 || dia > 160 || sys <= dia) {
      return 'Blood Pressure values must be realistic (e.g. 120/80, systolic > diastolic).';
    }
  }
  if (vitals.rr !== '' && vitals.rr !== undefined && vitals.rr !== null) {
    const err = validateNumberRange(vitals.rr, 'Respiratory Rate (RR)', { min: 5, max: 80, required: false });
    if (err) return err;
  }
  if (vitals.wt !== '' && vitals.wt !== undefined && vitals.wt !== null) {
    const err = validateNumberRange(vitals.wt, 'Weight (WT)', { min: 0.3, max: 400, required: false });
    if (err) return err;
  }
  const pulse = vitals.pr !== '' && vitals.pr !== undefined ? vitals.pr : vitals.hr;
  if (pulse !== '' && pulse !== undefined && pulse !== null) {
    const err = validateNumberRange(pulse, 'Pulse / Heart Rate', { min: 20, max: 250, required: false });
    if (err) return err;
  }
  if (vitals.temp !== '' && vitals.temp !== undefined && vitals.temp !== null) {
    const err = validateNumberRange(vitals.temp, 'Temperature', { min: 30, max: 45, required: false });
    if (err) return err;
  }
  if (vitals.ht !== '' && vitals.ht !== undefined && vitals.ht !== null) {
    const err = validateNumberRange(vitals.ht, 'Height (HT)', { min: 25, max: 260, required: false });
    if (err) return err;
  }
  if (vitals.o2_sat !== '' && vitals.o2_sat !== undefined && vitals.o2_sat !== null) {
    const err = validateNumberRange(vitals.o2_sat, 'O2 Saturation', { min: 40, max: 100, required: false });
    if (err) return err;
  }
  return null;
}
