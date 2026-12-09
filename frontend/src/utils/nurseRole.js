export const NURSE_DUTY_ROLES = [
  { value: 'Medication Nurse', label: 'Medication Nurse', description: 'MAR administration, QR scanning & scheduled doses' },
  { value: 'Nurse Attendant', label: 'Nurse Attendant', description: 'Vital signs, Intake/Output & IV fluid monitoring' },
  { value: 'Charge Nurse', label: 'Charge Nurse', description: 'Supervisory: nurse assignment, room/external transfers, order carry-out & shift sign-off' },
];

export const NURSE_SHIFTS = [
  { value: 'morning', label: 'Morning Shift (7-3 • 7:00 AM – 3:00 PM)', shortLabel: 'Morning (7-3)' },
  { value: 'afternoon', label: 'Afternoon Shift (3-11 • 3:00 PM – 11:00 PM)', shortLabel: 'Afternoon (3-11)' },
  { value: 'night', label: 'Night Shift (11-7 • 11:00 PM – 7:00 AM)', shortLabel: 'Night (11-7)' },
];

export function getManilaShiftNow() {
  const now = new Date();
  const manilaHour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      hour: '2-digit',
      hour12: false,
    }).format(now)
  );
  if (manilaHour >= 7 && manilaHour < 15) return 'morning';
  if (manilaHour >= 15 && manilaHour < 23) return 'afternoon';
  return 'night';
}

export function getManilaShiftCountdown(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(now);

  const getPart = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
  const hour = getPart('hour') % 24;
  const minute = getPart('minute');
  const second = getPart('second');
  const secOfDay = hour * 3600 + minute * 60 + second;

  let currentKey = 'night';
  let currentLabel = 'Night Shift (11-7)';
  let currentHours = '11:00 PM – 7:00 AM';
  let nextLabel = 'Morning (7-3)';
  let remainingSec = 0;

  if (hour >= 7 && hour < 15) {
    currentKey = 'morning';
    currentLabel = 'Morning Shift (7-3)';
    currentHours = '7:00 AM – 3:00 PM';
    nextLabel = 'Afternoon (3-11)';
    remainingSec = 15 * 3600 - secOfDay;
  } else if (hour >= 15 && hour < 23) {
    currentKey = 'afternoon';
    currentLabel = 'Afternoon Shift (3-11)';
    currentHours = '3:00 PM – 11:00 PM';
    nextLabel = 'Night (11-7)';
    remainingSec = 23 * 3600 - secOfDay;
  } else {
    currentKey = 'night';
    currentLabel = 'Night Shift (11-7)';
    currentHours = '11:00 PM – 7:00 AM';
    nextLabel = 'Morning (7-3)';
    remainingSec = hour >= 23 ? (24 * 3600 - secOfDay + 7 * 3600) : (7 * 3600 - secOfDay);
  }

  remainingSec = Math.max(0, remainingSec);
  const hrs = Math.floor(remainingSec / 3600);
  const mins = Math.floor((remainingSec % 3600) / 60);
  const secs = remainingSec % 60;
  const pad = (n) => String(n).padStart(2, '0');

  return {
    currentKey,
    currentLabel,
    currentHours,
    nextLabel,
    remainingSec,
    countdownText: `${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`,
  };
}

export function normalizeSingleNurseRole(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'charge nurse') return 'Charge Nurse';
  if (s === 'nurse attendant' || s === 'nursing attendant') return 'Nurse Attendant';
  if (s === 'medication nurse') return 'Medication Nurse';
  return '';
}

/**
 * Parse comma-separated string or array of nurse roles into a deduplicated canonical array.
 */
export function parseNurseRoles(input) {
  if (!input) return [];
  const rawList = Array.isArray(input)
    ? input
    : String(input).split(',').map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const item of rawList) {
    const norm = normalizeSingleNurseRole(item);
    if (norm && !out.includes(norm)) out.push(norm);
  }
  return out;
}

export function formatNurseRoles(roles) {
  const parsed = parseNurseRoles(roles);
  return parsed.length > 0 ? parsed.join(', ') : '';
}

export function isChargeNurseUser(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'nurse') {
    return parseNurseRoles(user.staff_position).includes('Charge Nurse');
  }
  return false;
}

export function isChargeNurseOnlyUser(user) {
  if (!user || user.role !== 'nurse') return false;
  const roles = parseNurseRoles(user.staff_position);
  return roles.length === 1 && roles[0] === 'Charge Nurse';
}

export function canUseMedicationScanner(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'nurse') {
    return parseNurseRoles(user.staff_position).includes('Medication Nurse');
  }
  return false;
}

export function getNursePositionLabel(user) {
  if (!user) return 'Nurse';
  if (user.role === 'admin') return 'Admin (Charge Nurse Access)';
  const roles = parseNurseRoles(user.staff_position);
  return roles.length > 0 ? roles.join(' • ') : 'Off Duty / Select Shift Role(s)';
}

export const NURSE_ROLE_CONTEXT_MAP = {
  'Medication Nurse': 'medication_nurse',
  'Nurse Attendant': 'nursing_attendant',
  'Charge Nurse': 'charge_nurse',
};

export function getAllowedNurseActivityContexts(user) {
  if (!user) return [];
  if (user.role === 'admin') return ['medication_nurse', 'nursing_attendant', 'charge_nurse'];
  if (user.role === 'doctor') return ['doctor'];
  if (user.role === 'nurse') {
    return parseNurseRoles(user.staff_position)
      .map((r) => NURSE_ROLE_CONTEXT_MAP[r])
      .filter(Boolean);
  }
  return [];
}

export function getDefaultNurseActivityContext(user) {
  if (!user) return 'medication_nurse';
  if (user.role === 'doctor') return 'doctor';
  const roles = parseNurseRoles(user.staff_position);
  if (user.role === 'admin' || roles.includes('Charge Nurse')) return 'charge_nurse';
  if (roles.includes('Medication Nurse')) return 'medication_nurse';
  if (roles.includes('Nurse Attendant')) return 'nursing_attendant';
  return 'medication_nurse';
}
