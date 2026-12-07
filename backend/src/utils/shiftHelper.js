const { getManilaDateParts } = require('./timezone');

/**
 * Determine RUR Hospital's 8-hour nursing shift in Asia/Manila time:
 * - Morning: 07:00 - 14:59
 * - Afternoon: 15:00 - 22:59
 * - Night: 23:00 - 06:59
 */
function getManilaShift(date = new Date()) {
  const { hour } = getManilaDateParts(date);
  if (hour >= 7 && hour < 15) return 'morning';
  if (hour >= 15 && hour < 23) return 'afternoon';
  return 'night';
}

/**
 * Return YYYY-MM-DD in Asia/Manila timezone.
 */
function getManilaTodayYmd(date = new Date()) {
  const { year, month, day } = getManilaDateParts(date);
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Classify a medication administration event into a specific nursing activity type.
 */
function classifyMedicationActivity(item) {
  const route = String(item?.route || '').trim().toLowerCase();
  const medName = String(item?.medication_name || '').trim().toLowerCase();
  const isAntibiotic = /(cillin|cef|ceft|cefurox|cefaz|azith|levo|cipro|metro|vanco|mero|genta|amika|clinda|doxy|piper|tazob|antibiotic)/i.test(medName);

  if (route === 'iv' || route === 'im' || route === 'sc') {
    if (isAntibiotic) return 'antibiotic_injection';
    return route === 'iv' ? 'iv_medication' : 'im_sc_injection';
  }
  if (route === 'oral') return 'oral_medication';
  if (route) return `${route}_medication`;
  return 'oral_medication';
}

module.exports = {
  getManilaShift,
  getManilaTodayYmd,
  classifyMedicationActivity,
};
