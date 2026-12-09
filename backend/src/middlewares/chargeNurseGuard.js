const VALID_NURSE_ROLES = ['Charge Nurse', 'Medication Nurse', 'Nurse Attendant'];

function normalizeSingleNurseRole(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'charge nurse') return 'Charge Nurse';
  if (s === 'nurse attendant' || s === 'nursing attendant') return 'Nurse Attendant';
  if (s === 'medication nurse') return 'Medication Nurse';
  return null;
}

/**
 * Parse comma-separated string or array of nurse roles into a deduplicated canonical list.
 */
function parseNurseRoles(input) {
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

function formatNurseRoles(roles) {
  const parsed = parseNurseRoles(roles);
  return parsed.length > 0 ? parsed.join(', ') : null;
}

/**
 * Option A Charge Nurse guard middleware.
 * Allows non-nurse authorized roles (admin, doctor, info_desk) to proceed when
 * the route already permits them, while requiring any 'nurse' user to hold
 * 'Charge Nurse' among their active shift role(s) in User.staff_position.
 */
function isChargeNurseUser(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'nurse') {
    return parseNurseRoles(user.staff_position).includes('Charge Nurse');
  }
  return false;
}

const requireChargeNurseForNurses = (actionLabel = 'perform this supervisory action') => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    if (req.user.role === 'nurse' && !isChargeNurseUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Only a Charge Nurse can ${actionLabel}.`,
      });
    }

    next();
  };
};

module.exports = {
  VALID_NURSE_ROLES,
  normalizeSingleNurseRole,
  parseNurseRoles,
  formatNurseRoles,
  isChargeNurseUser,
  requireChargeNurseForNurses,
};
