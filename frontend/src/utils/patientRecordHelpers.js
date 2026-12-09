export function calculateAgeFromDob(dob, fallbackAge) {
  if (fallbackAge !== null && fallbackAge !== undefined && fallbackAge !== '') {
    return `${fallbackAge} yrs`;
  }
  if (!dob) return '—';
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return String(dob);
  const diff = Date.now() - birth.getTime();
  const years = Math.abs(new Date(diff).getUTCFullYear() - 1970);
  return `${years} yrs`;
}

export function formatDoctorName(doc, fallback = '—') {
  if (!doc) return fallback;
  const full = [doc.first_name, doc.last_name].filter(Boolean).join(' ').trim();
  return full ? `Dr. ${full}` : fallback;
}

export function formatStaffName(staff, fallback = '—') {
  if (!staff) return fallback;
  const full = [staff.first_name, staff.last_name].filter(Boolean).join(' ').trim();
  return full || fallback;
}

export function formatDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

export function formatDateOnly(val) {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
}

export function toManilaYmd(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(d);
}

export function getConsultationReferenceDate(c) {
  if (!c) return null;
  if (c.status === 'waiting' && c.scheduled_time) return c.scheduled_time;
  if (c.status === 'completed' || c.status === 'admitted') return c.updated_at || c.created_at;
  return c.created_at;
}

export function formatPatientTypeLabel(type) {
  switch (type) {
    case 'admitted': return 'Admitted';
    case 'pending_admission': return 'Pending Admission';
    case 'outpatient': return 'Outpatient';
    case 'discharged': return 'Discharged';
    default: return 'Registered';
  }
}

export function formatConsultationType(type) {
  switch (type) {
    case 'opd': return 'ER / OPD';
    case 'inpatient_initial': return 'Inpatient Initial';
    case 'inpatient_followup': return 'Ward Round';
    default: return type ? type.replace(/_/g, ' ') : 'Consultation';
  }
}

export function formatConsultationStatus(c) {
  if (!c) return { label: 'Unknown', tone: 'pending' };
  if (c.status === 'completed') return { label: 'Completed', tone: 'completed' };
  if (c.status === 'admitted') return { label: 'Admitted', tone: 'active' };
  if (c.status === 'in_session') return { label: 'In Session', tone: 'pending' };
  if (c.status === 'waiting') {
    const isFuture = c.scheduled_time && new Date(c.scheduled_time).getTime() > Date.now();
    return { label: isFuture ? 'Scheduled Round' : 'Waiting', tone: 'pending' };
  }
  return { label: c.status || 'Unknown', tone: 'pending' };
}

export function formatMedicationFrequency(item) {
  if (!item) return '—';
  const freq = item.frequency;
  const unit = item.frequency_unit || 'daily';
  if (unit === 'hourly') {
    const hrs = item.interval_hours || freq;
    return hrs ? `Every ${hrs} hr${Number(hrs) === 1 ? '' : 's'}` : 'Hourly';
  }
  const base = freq ? `${freq}x ${unit}` : unit;
  return item.interval_hours ? `${base} (q${item.interval_hours}h)` : base;
}

export function getVitalMetrics(vs) {
  if (!vs || typeof vs !== 'object') return [];
  const weightVal = vs.wt ?? vs.weight;
  const heightVal = vs.ht ?? vs.height;
  const prVal = vs.pr ?? vs.hr;
  return [
    vs.bp && { label: 'BP', value: vs.bp },
    prVal && { label: 'PR / HR', value: `${prVal} bpm` },
    vs.rr && { label: 'RR', value: `${vs.rr}` },
    vs.temp && { label: 'Temp', value: `${vs.temp} °C` },
    vs.o2_sat && { label: 'O2 Sat', value: `${vs.o2_sat}%` },
    weightVal && { label: 'Weight', value: `${weightVal} kg` },
    heightVal && { label: 'Height', value: `${heightVal} cm` },
  ].filter(Boolean);
}

export function hasPopulatedObjectData(obj) {
  if (!obj || typeof obj !== 'object') return false;
  return Object.values(obj).some((val) => {
    if (Array.isArray(val)) return val.length > 0;
    if (val && typeof val === 'object') return hasPopulatedObjectData(val);
    if (typeof val === 'boolean') return val;
    return Boolean(val && String(val).trim() !== '');
  });
}
