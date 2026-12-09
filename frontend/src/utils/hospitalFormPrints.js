function esc(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const CONTRAPTION_OPTIONS = [
  { key: 'O2', label: 'O2 @ ___ LPM' },
  { key: 'NGT', label: 'NGT' },
  { key: 'Foley Cath', label: 'Foley Cath' },
  { key: 'Pulse Ox', label: 'Pulse Ox' },
  { key: 'None', label: 'None' },
  { key: 'Others', label: 'Others' },
];

export const OUT_CLEARANCE_DEPARTMENTS = [
  { key: 'nurse_station', label: 'Nurse Station' },
  { key: 'radiology', label: 'Radiology' },
  { key: 'laboratory', label: 'Laboratory' },
  { key: 'cashier', label: 'Cashier' },
  { key: 'records', label: 'Records' },
];

export const IN_EQUIPMENT_ITEMS = [
  { key: 'bedpan_urinal', label: 'Bedpan / Urinal' },
  { key: 'kidney_basin', label: 'Kidney Basin' },
  { key: 'basin', label: 'Basin' },
  { key: 'bed_sheet', label: 'Bed Sheet' },
  { key: 'ice_cap', label: 'Ice Cap' },
  { key: 'patient_cap', label: 'Patient Cap' },
];

export const CONDITION_ON_DISCHARGE_OPTIONS = [
  'Recovered',
  'Improved',
  'Unimproved',
  'Died',
  'Autopsy',
];

export const DISCHARGE_DISPOSITION_OPTIONS = [
  'Discharged',
  'Transferred',
  'HAMA/DAMA',
  'Absconded',
  'Not Autopsied',
];

export function formatContraptionsSummary(contraptions) {
  if (!contraptions || typeof contraptions !== 'object') return 'None';
  const items = Array.isArray(contraptions.items) ? contraptions.items : [];
  if (items.length === 0) return 'None';
  return items
    .map((item) => {
      if (item === 'O2') return contraptions.o2_lpm ? `O2 @ ${contraptions.o2_lpm} LPM` : 'O2';
      if (item === 'Others') return contraptions.others ? `Others (${contraptions.others})` : 'Others';
      return item;
    })
    .join(', ');
}

export function computeDaysInHospital(admissionDate, dischargeDate, fallbackDays) {
  if (fallbackDays !== null && fallbackDays !== undefined && fallbackDays !== '') {
    return `${fallbackDays} day(s)`;
  }
  if (!admissionDate) return '—';
  const start = new Date(admissionDate).getTime();
  const end = dischargeDate ? new Date(dischargeDate).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return '—';
  const diffDays = Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
  return `${diffDays} day(s)`;
}

function formatDatePart(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', year: 'numeric', month: 'short', day: '2-digit' });
}

function formatTimePart(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hour12: true });
}

const PRINT_BASE_CSS = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; background: #fff; font-size: 12px; }
  .sheet { max-width: 780px; margin: 0 auto 24px auto; border: 1.5px solid #1e293b; padding: 18px 20px; page-break-after: always; }
  .sheet:last-child { page-break-after: auto; }
  .hosp-head { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
  .hosp-title { font-size: 15px; font-weight: 800; letter-spacing: 0.4px; text-transform: uppercase; }
  .hosp-sub { font-size: 11px; color: #475569; margin-top: 2px; }
  .form-title { font-size: 14px; font-weight: 800; text-decoration: underline; margin-top: 8px; letter-spacing: 0.6px; }
  table.grid-form { width: 100%; border-collapse: collapse; margin-top: 8px; }
  table.grid-form td, table.grid-form th { border: 1px solid #334155; padding: 6px 8px; vertical-align: top; font-size: 11.5px; }
  table.grid-form th { background: #f1f5f9; text-align: left; font-weight: 700; text-transform: uppercase; font-size: 10.5px; }
  .lbl { display: block; font-size: 9.5px; font-weight: 700; color: #475569; text-transform: uppercase; margin-bottom: 2px; }
  .val { font-size: 12px; font-weight: 600; color: #0f172a; }
  .check-row { display: flex; align-items: center; gap: 6px; margin: 3px 0; font-size: 11.5px; }
  .box { display: inline-flex; width: 14px; height: 14px; border: 1.3px solid #0f172a; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; flex-shrink: 0; }
  .sig-row { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 28px; padding-top: 10px; }
  .sig-box { text-align: center; }
  .sig-line { border-top: 1px solid #0f172a; padding-top: 4px; font-size: 11px; font-weight: 600; }
  .qr-box { text-align: center; margin-top: 14px; padding: 10px; border: 1px dashed #64748b; border-radius: 6px; }
`;

export function openAdmissionSlipPrint({ admission, consultation, medications = [], doctorOrders = null }) {
  if (!admission) return;
  const p = admission.patient || {};
  const orders = doctorOrders || consultation?.doctor_orders || {};
  const contraptions = admission.contraptions || {};
  const checkedItems = Array.isArray(contraptions.items) ? contraptions.items : [];
  const ivfText = [
    ...(Array.isArray(orders.ivf_fluids) ? orders.ivf_fluids : []),
    orders.ivf_others,
  ].filter(Boolean).join(', ') + (orders.ivf_rate ? ` @ ${orders.ivf_rate} ${orders.ivf_unit || 'gtts/min'}` : '');
  const labsList = [
    ...(Array.isArray(orders.diagnostics) ? orders.diagnostics : []),
    orders.diagnostics_others,
  ].filter(Boolean);

  const html = `
    <html>
      <head>
        <title>Admission Slip — Confinement #${admission.id}</title>
        <style>${PRINT_BASE_CSS}</style>
      </head>
      <body>
        <div class="sheet">
          <div class="hosp-head">
            <div class="hosp-title">Renato Umali Reyes Hospital of Bongabong</div>
            <div class="hosp-sub">Labasan, Bongabong, Oriental Mindoro</div>
            <div class="form-title">ADMISSION SLIP</div>
          </div>
          <table class="grid-form">
            <tr>
              <td colspan="2"><span class="lbl">Ward / Room &amp; Bed</span><span class="val">${esc(admission.room?.room_number || admission.source_ward || 'Unassigned')}${admission.bed?.bed_number ? ` — ${esc(admission.bed.bed_number)}` : ''}</span></td>
              <td><span class="lbl">Hosp. Case No.</span><span class="val">CASE-${String(admission.id).padStart(5, '0')}</span></td>
            </tr>
            <tr>
              <td colspan="2"><span class="lbl">Name</span><span class="val">${esc(p.last_name || '')}, ${esc(p.first_name || '')}</span></td>
              <td><span class="lbl">Date of Admission</span><span class="val">${esc(formatDatePart(admission.admission_date))}</span></td>
            </tr>
            <tr>
              <td colspan="2"><span class="lbl">Address</span><span class="val">${esc(p.address || '—')}</span></td>
              <td><span class="lbl">Time of Admission</span><span class="val">${esc(formatTimePart(admission.admission_date))}</span></td>
            </tr>
            <tr>
              <td colspan="3"><span class="lbl">Admitting Diagnosis</span><span class="val">${esc(admission.diagnosis || consultation?.admitting_diagnosis || consultation?.diagnosis || '—')}</span></td>
            </tr>
          </table>
          <table class="grid-form" style="margin-top:0;">
            <tr>
              <td><span class="lbl">Sex</span><span class="val" style="text-transform:capitalize;">${esc(p.gender || '—')}</span></td>
              <td><span class="lbl">Age</span><span class="val">${esc(p.age ?? admission.age_at_admission ?? '—')}</span></td>
              <td><span class="lbl">CS</span><span class="val" style="text-transform:capitalize;">${esc(p.civil_status || '—')}</span></td>
              <td><span class="lbl">Religion</span><span class="val">${esc(p.religion || admission.religion || '—')}</span></td>
              <td><span class="lbl">Diet</span><span class="val">${esc(orders.diet_type ? `${orders.diet_type}${orders.diet_others ? ` (${orders.diet_others})` : ''}` : '—')}</span></td>
            </tr>
            <tr>
              <td colspan="3"><span class="lbl">IV Fluids</span><span class="val">${esc(ivfText || '—')}</span></td>
              <td colspan="2"><span class="lbl">Side Drip</span><span class="val">${esc(admission.side_drip || '—')}</span></td>
            </tr>
          </table>
          <table class="grid-form" style="margin-top:0;">
            <tr>
              <th style="width:44%;">Medications</th>
              <th style="width:28%;">Contraptions</th>
              <th style="width:28%;">Laboratories</th>
            </tr>
            <tr>
              <td>
                ${medications.length > 0
                  ? medications.map((m) => `<div style="margin-bottom:4px;">• <strong>${esc(m.medication_name)}</strong> ${esc(m.dosage)} (${esc(m.route || 'oral')})</div>`).join('')
                  : '<span style="color:#64748b;">No active in-hospital medications</span>'}
              </td>
              <td>
                ${CONTRAPTION_OPTIONS.map((opt) => {
                  const isChecked = checkedItems.includes(opt.key);
                  let labelText = opt.label;
                  if (opt.key === 'O2') labelText = `O2 @ ${esc(contraptions.o2_lpm || '___')} LPM`;
                  if (opt.key === 'Others') labelText = `Others: ${esc(contraptions.others || '')}`;
                  return `<div class="check-row"><span class="box">${isChecked ? '✓' : ''}</span><span>${labelText}</span></div>`;
                }).join('')}
              </td>
              <td>
                ${labsList.length > 0
                  ? labsList.map((lab) => `<div style="margin-bottom:3px;">• ${esc(lab)}</div>`).join('')
                  : '<span style="color:#64748b;">None ordered</span>'}
              </td>
            </tr>
            <tr>
              <td><span class="lbl">Attending Physician</span><span class="val">${admission.doctor ? `Dr. ${esc(admission.doctor.first_name)} ${esc(admission.doctor.last_name)}` : '—'}</span></td>
              <td colspan="2"><span class="lbl">Special Endorsement</span><div class="val" style="min-height:40px; white-space:pre-wrap;">${esc(admission.special_endorsement || '—')}</div></td>
            </tr>
          </table>
        </div>
      </body>
    </html>
  `;

  const w = window.open('', '', 'width=860,height=860');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => {
    w.print();
    w.close();
  }, 450);
}

export function openDischargeDocumentsPrint({ admission, prescription, qrCodeStr = '', checkedByName = '', originUrl = window.location.origin }) {
  if (!admission) return;
  const p = admission.patient || {};
  const slip = admission.discharge_slip_data || {};
  const outClearance = slip.out_clearance || {};
  const inEquipment = slip.in_equipment || {};
  const items = prescription?.items || [];
  const docName = admission.doctor ? `Dr. ${admission.doctor.first_name} ${admission.doctor.last_name}` : 'Physician on Duty';
  const dischargeDt = admission.discharge_date || new Date().toISOString();
  const followUpLabel = admission.follow_up_date ? formatDatePart(admission.follow_up_date) : 'OPD Follow-Up Schedule';

  const padMedRows = items.map((item, idx) => `
    <tr>
      <td>${idx + 1}. <strong>${esc(item.medication_name)}</strong></td>
      <td>${esc(item.dosage)}</td>
      <td>${esc(item.frequency)}x ${esc(item.frequency_unit || 'daily')}</td>
      <td>${esc(item.start_time || '—')}</td>
      <td>${esc(item.instructions || '—')}</td>
      <td>${esc(formatDatePart(item.start_date))}</td>
      <td>${esc(formatDatePart(item.end_date))}</td>
    </tr>
  `).join('');

  const blankRowsCount = Math.max(0, 6 - items.length);
  const blankRows = Array.from({ length: blankRowsCount }, (_, i) => `
    <tr><td>${items.length + i + 1}.</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
  `).join('');

  const qrBlock = qrCodeStr
    ? `<div class="qr-box">
        <img src="https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=${encodeURIComponent(`${originUrl}/register?code=${qrCodeStr}`)}" alt="Discharge QR" width="130" height="130" />
        <div style="font-size:11px; margin-top:6px; color:#334155;">Scan this QR code in the patient app to bind your home medication schedule.</div>
        <div style="font-family:monospace; font-size:10px; margin-top:3px;">${esc(qrCodeStr)}</div>
      </div>`
    : '';

  const html = `
    <html>
      <head>
        <title>Discharge Package — ${esc(p.first_name)} ${esc(p.last_name)}</title>
        <style>${PRINT_BASE_CSS}</style>
      </head>
      <body>
        <!-- PAGE 1: HOME MEDICATION SHEET -->
        <div class="sheet">
          <div class="hosp-head">
            <div class="hosp-title">Renato Umali Reyes Hospital of Bongabong</div>
            <div class="hosp-sub">Labasan, Bongabong, Oriental Mindoro</div>
            <div class="form-title">HOME MEDICATION SHEET</div>
          </div>
          <table class="grid-form">
            <tr>
              <td colspan="2"><span class="lbl">Name (Surname, Given Name)</span><span class="val">${esc(p.last_name || '')}, ${esc(p.first_name || '')}</span></td>
              <td><span class="lbl">Age</span><span class="val">${esc(p.age ?? admission.age_at_admission ?? '—')}</span></td>
              <td><span class="lbl">Hosp. No. / Date</span><span class="val">CASE-${String(admission.id).padStart(5, '0')} • ${esc(formatDatePart(dischargeDt))}</span></td>
            </tr>
            <tr>
              <td colspan="4"><span class="lbl">Address</span><span class="val">${esc(p.address || '—')}</span></td>
            </tr>
            <tr>
              <td colspan="4"><span class="lbl">Final Diagnosis</span><span class="val">${esc(admission.final_diagnosis || admission.diagnosis || '—')}</span></td>
            </tr>
          </table>
          <table class="grid-form">
            <thead>
              <tr>
                <th>Name of Medicine</th>
                <th>Dosage</th>
                <th>Frequency</th>
                <th>Time</th>
                <th>Remarks</th>
                <th>Start</th>
                <th>End</th>
              </tr>
            </thead>
            <tbody>
              ${padMedRows}${blankRows}
            </tbody>
          </table>
          <div style="margin-top:14px; font-size:11.5px; line-height:1.5;">
            <strong>PAALALA:</strong>
            <ul style="margin:6px 0 10px 18px; padding:0;">
              <li>Iodized salt ang gamitin bilang panangkap sa pagkain.</li>
              <li>Kumain ng gulay at prutas, uminom ng maraming tubig at katas ng prutas araw-araw.</li>
              <li>Dalhin ang papel na ito sa pagbalik sa <strong>${esc(followUpLabel)}</strong> upang komunsulta.</li>
              ${admission.follow_up_instructions ? `<li><strong>Doctor's Advice:</strong> ${esc(admission.follow_up_instructions)}</li>` : ''}
            </ul>
            <strong>ORAS NG KONSULTA:</strong>
            <div style="margin-left:14px; font-size:11px; margin-top:4px;">
              <div><strong>LUNES - MARTES</strong> = OPD CHECK UP (9:00 am – 12:00 nn; 1:00 pm – 3:00 pm)</div>
              <div><strong>MYERKULES</strong> = PRENATAL CHECK UP (9:00 am – 12:00 nn; 1:00 pm – 3:00 pm)</div>
              <div><strong>HWEBES - BYERNES</strong> = OPD CHECK UP (9:00 am – 12:00 nn; 1:00 pm – 3:00 pm)</div>
              <div><strong>WALANG KONSULTA SA SABADO AT LINGGO AT TUWING PIYESTA OPISYAL</strong></div>
            </div>
          </div>
          ${qrBlock}
          <div class="sig-row">
            <div class="sig-box"><div class="sig-line">Signature of Nurse / Midwife / Nursing Attendant</div></div>
            <div class="sig-box"><div style="font-size:11px; font-weight:700; margin-bottom:2px;">${esc(docName)}</div><div class="sig-line">Physician on Duty</div></div>
          </div>
        </div>

        <!-- PAGE 2: DISCHARGE SLIP -->
        <div class="sheet">
          <div class="hosp-head">
            <div class="hosp-title">RUR Hospital of Bongabong</div>
            <div class="hosp-sub">Labasan, Bongabong, Oriental Mindoro</div>
            <div class="form-title">DISCHARGE SLIP</div>
          </div>
          <table class="grid-form">
            <tr>
              <td colspan="2"><span class="lbl">Name</span><span class="val">${esc(p.first_name || '')} ${esc(p.last_name || '')}</span></td>
              <td><span class="lbl">Date</span><span class="val">${esc(formatDatePart(dischargeDt))}</span></td>
            </tr>
            <tr>
              <td><span class="lbl">Address</span><span class="val">${esc(p.address || '—')}</span></td>
              <td><span class="lbl">Ward</span><span class="val">${esc(admission.room?.room_number || admission.source_ward || '—')}</span></td>
              <td><span class="lbl">Bed</span><span class="val">${esc(admission.bed?.bed_number || '—')}</span></td>
            </tr>
          </table>
          <table class="grid-form" style="margin-top:10px;">
            <tr>
              <th style="width:50%;">OUT — Clearance Departments</th>
              <th style="width:50%;">IN — Equipment &amp; Linen Checklist</th>
            </tr>
            <tr>
              <td>
                ${OUT_CLEARANCE_DEPARTMENTS.map((d) => `
                  <div class="check-row"><span class="box">${outClearance[d.key] ? '✓' : ''}</span><span>${esc(d.label)}</span></div>
                `).join('')}
              </td>
              <td>
                ${IN_EQUIPMENT_ITEMS.map((item) => `
                  <div class="check-row"><span class="box">${inEquipment[item.key] ? '✓' : ''}</span><span>${esc(item.label)}</span></div>
                `).join('')}
              </td>
            </tr>
          </table>
          <table class="grid-form" style="margin-top:0;">
            <tr>
              <td><span class="lbl">PhilHealth</span><span class="val">${esc(slip.philhealth_status || (admission.philhealth_nbb ? 'PhilHealth NBB' : 'Non-NBB / Self-Pay'))}</span></td>
              <td><span class="lbl">Checked By</span><span class="val">${esc(slip.checked_by || checkedByName || 'Information Desk')}</span></td>
            </tr>
            <tr>
              <td colspan="2"><span class="lbl">Remarks</span><span class="val">${esc(slip.remarks || 'Cleared for discharge')}</span></td>
            </tr>
          </table>
        </div>

        <!-- PAGE 3: CLINICAL FACE SHEET -->
        <div class="sheet">
          <div class="hosp-head">
            <div class="hosp-title">Renato Umali Reyes Hospital of Bongabong</div>
            <div class="hosp-sub">Labasan, Bongabong, Oriental Mindoro</div>
            <div class="form-title">CLINICAL FACE SHEET</div>
            <div style="font-size:11px; font-weight:700; margin-top:4px;">Hospital Case No.: CASE-${String(admission.id).padStart(5, '0')}</div>
          </div>
          <table class="grid-form">
            <tr>
              <td colspan="2"><span class="lbl">Name</span><span class="val">${esc(p.last_name || '')}, ${esc(p.first_name || '')}</span></td>
              <td><span class="lbl">Age / Sex</span><span class="val">${esc(p.age ?? admission.age_at_admission ?? '—')} / ${esc(p.gender || '—')}</span></td>
              <td><span class="lbl">Category of Patient</span><span class="val">${esc(p.category_of_patient || admission.category_of_patient || '—')}</span></td>
            </tr>
            <tr>
              <td colspan="2"><span class="lbl">Home Address</span><span class="val">${esc(p.address || '—')}</span></td>
              <td><span class="lbl">Contact Number</span><span class="val">${esc(p.contact_number || '—')}</span></td>
              <td><span class="lbl">Occupation</span><span class="val">${esc(p.occupation || '—')}</span></td>
            </tr>
            <tr>
              <td><span class="lbl">Date of Birth</span><span class="val">${esc(formatDatePart(p.date_of_birth))}</span></td>
              <td><span class="lbl">Place of Birth</span><span class="val">${esc(p.place_of_birth || '—')}</span></td>
              <td><span class="lbl">Civil Status</span><span class="val">${esc(p.civil_status || '—')}</span></td>
              <td><span class="lbl">Religion / Nationality</span><span class="val">${esc(p.religion || '—')} / ${esc(p.nationality || 'Filipino')}</span></td>
            </tr>
            <tr>
              <td><span class="lbl">Next of Kin</span><span class="val">${esc(p.next_of_kin || '—')}</span></td>
              <td><span class="lbl">Relationship</span><span class="val">${esc(p.relationship || '—')}</span></td>
              <td colspan="2"><span class="lbl">Emergency Contact Address</span><span class="val">${esc(p.emergency_contact_address || p.address || '—')}</span></td>
            </tr>
            <tr>
              <td><span class="lbl">Date Admitted</span><span class="val">${esc(formatDatePart(admission.admission_date))} (${esc(formatTimePart(admission.admission_date))})</span></td>
              <td><span class="lbl">Date Discharged</span><span class="val">${esc(formatDatePart(dischargeDt))} (${esc(formatTimePart(dischargeDt))})</span></td>
              <td><span class="lbl">No. of Days in Hospital</span><span class="val">${esc(computeDaysInHospital(admission.admission_date, dischargeDt, admission.source_total_days))}</span></td>
              <td><span class="lbl">Ward / Bed No.</span><span class="val">${esc(admission.room?.room_number || '—')}${admission.bed?.bed_number ? ` • ${esc(admission.bed.bed_number)}` : ''}</span></td>
            </tr>
          </table>
          <table class="grid-form" style="margin-top:0;">
            <tr>
              <td style="width:40%;"><span class="lbl">Admitting Diagnosis</span><span class="val">${esc(admission.diagnosis || '—')}</span></td>
              <td style="width:30%;">
                <span class="lbl">Condition on Discharge</span>
                ${CONDITION_ON_DISCHARGE_OPTIONS.map((opt) => `
                  <div class="check-row"><span class="box">${admission.condition_at_discharge === opt ? '✓' : ''}</span><span>${esc(opt)}</span></div>
                `).join('')}
              </td>
              <td style="width:30%;">
                <span class="lbl">Disposition</span>
                ${DISCHARGE_DISPOSITION_OPTIONS.map((opt) => `
                  <div class="check-row"><span class="box">${(admission.discharge_disposition || 'Discharged') === opt ? '✓' : ''}</span><span>${esc(opt)}</span></div>
                `).join('')}
              </td>
            </tr>
            <tr>
              <td colspan="2"><span class="lbl">Attending Physician</span><span class="val">${esc(docName)}</span></td>
              <td><span class="lbl">Admitting Nurse / Clerk</span><span class="val">${esc(admission.admittedBy ? `${admission.admittedBy.first_name} ${admission.admittedBy.last_name}` : (admission.source_admitting_clerk || 'Information Desk'))}</span></td>
            </tr>
            <tr>
              <td colspan="2"><span class="lbl">Final Diagnosis</span><span class="val">${esc(admission.final_diagnosis || admission.diagnosis || '—')}</span></td>
              <td><span class="lbl">Code No. (ICD / RVU)</span><span class="val">${esc(admission.icd_code || admission.source_icd_rvu_code || '—')}</span></td>
            </tr>
            <tr>
              <td colspan="3"><span class="lbl">Complication</span><span class="val">${esc(admission.complication || 'None')}</span></td>
            </tr>
            <tr>
              <td colspan="3"><span class="lbl">Surgical Procedure / Pathological Reports</span><span class="val">${esc(admission.surgical_procedure || 'None')}</span></td>
            </tr>
          </table>
        </div>
      </body>
    </html>
  `;

  const w = window.open('', '', 'width=900,height=900');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => {
    w.print();
    w.close();
  }, 500);
}
