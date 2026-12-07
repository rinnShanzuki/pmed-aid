const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns Asia/Manila calendar components for a Date.
 */
function getManilaDateParts(date = new Date()) {
  const shifted = new Date(new Date(date).getTime() + MANILA_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(), // 0-indexed
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(), // 0=Sun..6=Sat
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

/**
 * Returns UTC Date boundaries for an Asia/Manila calendar day (no DST).
 * @param {Date} [referenceDate]
 * @param {number} [daysOffset] - e.g. -6 for 6 days ago, 1 for tomorrow
 * @returns {{ start: Date, end: Date }}
 */
function getManilaDayBounds(referenceDate = new Date(), daysOffset = 0) {
  const shifted = new Date(referenceDate.getTime() + MANILA_OFFSET_MS);
  const startMs =
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) -
    MANILA_OFFSET_MS +
    daysOffset * DAY_MS;
  const start = new Date(startMs);
  const end = new Date(startMs + DAY_MS);
  return { start, end };
}

/**
 * Returns UTC Date boundaries for a YYYY-MM-DD date string in Asia/Manila.
 */
function getManilaDayBoundsFromYmd(ymd) {
  const match = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const startMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) - MANILA_OFFSET_MS;
    return { start: new Date(startMs), end: new Date(startMs + DAY_MS) };
  }
  const parsed = new Date(ymd);
  return getManilaDayBounds(Number.isNaN(parsed.getTime()) ? new Date() : parsed, 0);
}

/**
 * Returns UTC Date boundaries for an Asia/Manila calendar month.
 * @param {Date} [referenceDate]
 * @param {number} [monthsOffset] - e.g. -3 for 3 months ago
 */
function getManilaMonthBounds(referenceDate = new Date(), monthsOffset = 0) {
  const parts = getManilaDateParts(referenceDate);
  const target = new Date(Date.UTC(parts.year, parts.month + monthsOffset, 1));
  const year = target.getUTCFullYear();
  const month = target.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1) - MANILA_OFFSET_MS);
  const end = new Date(Date.UTC(year, month + 1, 1) - MANILA_OFFSET_MS - 1);
  return { start, end, year, month };
}

/**
 * Formats a Date into an Asia/Manila label matching en-US toLocaleDateString options.
 */
function formatManilaDate(date, options) {
  return new Date(date).toLocaleDateString('en-US', {
    ...options,
    timeZone: 'Asia/Manila',
  });
}

module.exports = {
  getManilaDateParts,
  getManilaDayBounds,
  getManilaDayBoundsFromYmd,
  getManilaMonthBounds,
  formatManilaDate,
  MANILA_OFFSET_MS,
};
