export function getPrescriptionPurposeLabel(rx) {
  if (!rx) return 'Prescription Order';
  if (rx.type === 'discharge') return 'Discharge / Take-Home';
  const consultType = rx.consultation?.consultation_type;
  if (consultType === 'inpatient_followup') return 'Ward Round / Follow-Up';
  if (consultType === 'inpatient_initial') return 'Admission / Initial Order';
  if (consultType === 'outpatient') return 'Outpatient Consultation';
  if (rx.type === 'in_hospital') return 'In-Hospital Order';
  return 'Prescription Order';
}

export function getOrderMedicationPreview(rx, maxItems = 3) {
  const items = Array.isArray(rx?.items) ? rx.items : [];
  if (items.length === 0) return 'No items encoded';
  const names = items.map((it) => `${it.medication_name}${it.dosage ? ` (${it.dosage})` : ''}`);
  if (names.length <= maxItems) return names.join(', ');
  return `${names.slice(0, maxItems).join(', ')} +${names.length - maxItems} more`;
}

function getRxTimestamp(rx) {
  const raw = rx?.created_at || rx?.createdAt;
  const ts = raw ? new Date(raw).getTime() : 0;
  return Number.isNaN(ts) ? 0 : ts;
}

export function formatRxDateTime(rx) {
  const raw = rx?.created_at || rx?.createdAt;
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function buildConfinementGroups(orders) {
  const map = new Map();

  for (const rx of orders) {
    const admId = rx.admission_id || rx.admission?.id || null;
    const key = admId ? `adm-${admId}` : 'outpatient';
    if (!map.has(key)) {
      const adm = rx.admission || null;
      const roomStr = adm?.room?.room_number
        ? `${adm.room.room_number}${adm.bed?.bed_number ? ` • ${adm.bed.bed_number}` : ''}`
        : null;
      map.set(key, {
        key,
        admissionId: admId,
        admission: adm,
        roomStr,
        label: admId ? `Admission #${admId}` : 'Outpatient / General Visits',
        status: adm?.status || null,
        admissionDate: adm?.admission_date || null,
        dischargeDate: adm?.discharge_date || null,
        inHospitalOrders: [],
        dischargeOrders: [],
        otherOrders: [],
        latestTimestamp: 0,
      });
    }
    const grp = map.get(key);
    const ts = getRxTimestamp(rx);
    if (ts > grp.latestTimestamp) grp.latestTimestamp = ts;

    if (rx.type === 'discharge') grp.dischargeOrders.push(rx);
    else if (rx.type === 'in_hospital') grp.inHospitalOrders.push(rx);
    else grp.otherOrders.push(rx);
  }

  return Array.from(map.values()).sort((a, b) => b.latestTimestamp - a.latestTimestamp);
}

export function groupPrescriptionsByPatient(list = []) {
  const byPatient = new Map();

  for (const rx of list) {
    const pid = rx.patient_id ?? rx.patient?.id ?? `rx-${rx.id}`;
    if (!byPatient.has(pid)) {
      const fullName = `${rx.patient?.first_name || ''} ${rx.patient?.last_name || ''}`.trim() || `Patient #${pid}`;
      byPatient.set(pid, {
        patientId: pid,
        patient: rx.patient || null,
        patientName: fullName,
        orders: [],
      });
    }
    byPatient.get(pid).orders.push(rx);
  }

  return Array.from(byPatient.values()).map((entry) => {
    const orders = [...entry.orders].sort((a, b) => {
      const diff = getRxTimestamp(b) - getRxTimestamp(a);
      return diff !== 0 ? diff : (b.id || 0) - (a.id || 0);
    });

    const inHospitalCount = orders.filter((r) => r.type === 'in_hospital').length;
    const dischargeCount = orders.filter((r) => r.type === 'discharge').length;
    const outpatientCount = orders.filter((r) => r.type === 'outpatient').length;
    const activeCount = orders.filter((r) => r.status === 'active').length;
    const completedCount = orders.filter((r) => r.status === 'completed').length;
    const totalItems = orders.reduce((sum, r) => sum + (r.items?.length || 0), 0);

    const uniqueMeds = [];
    for (const r of orders) {
      for (const it of r.items || []) {
        if (it.medication_name && !uniqueMeds.includes(it.medication_name)) {
          uniqueMeds.push(it.medication_name);
        }
      }
    }
    const medPreview =
      uniqueMeds.length === 0
        ? 'No items encoded'
        : uniqueMeds.length <= 2
          ? uniqueMeds.join(', ')
          : `${uniqueMeds.slice(0, 2).join(', ')} +${uniqueMeds.length - 2} more`;

    const latestOrder = orders[0] || null;
    return {
      ...entry,
      orders,
      inHospitalCount,
      dischargeCount,
      outpatientCount,
      totalOrders: orders.length,
      totalItems,
      activeCount,
      completedCount,
      medPreview,
      latestOrder,
      latestTimestamp: getRxTimestamp(latestOrder),
      confinementGroups: buildConfinementGroups(orders),
    };
  });
}
