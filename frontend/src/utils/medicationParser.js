/**
 * Parses dosage strength and available units (e.g. mg, ml, g, mcg, IU)
 * from a hospital formulary medication name.
 */
export const ALL_DOSAGE_UNITS = ['mg', 'ml', 'g', 'mcg', 'IU', 'custom'];

function cleanNum(numStr) {
  return String(numStr || '').trim();
}

function normalizeMassUnit(rawUnit) {
  const lower = String(rawUnit || '').toLowerCase().replace(/\./g, '');
  if (lower === 'mg') return 'mg';
  if (lower === 'mcg' || lower === 'micrograms' || lower === 'microgram') return 'mcg';
  if (lower === 'g') return 'g';
  if (lower === 'iu' || lower === 'i.u') return 'IU';
  if (lower === 'ml' || lower === 'l' || lower === 'liter') return 'ml';
  if (lower === 'meq') return 'custom';
  return 'custom';
}

export function parseMedicationDosage(medicationName, formulary = []) {
  const trimmed = String(medicationName || '').trim();
  if (!trimmed) {
    return {
      matched: false,
      units: ALL_DOSAGE_UNITS,
      valuesByUnit: {},
      defaultUnit: 'mg',
      defaultDosage: '',
    };
  }

  const exactMed = Array.isArray(formulary)
    ? formulary.find((m) => m.name.trim().toLowerCase() === trimmed.toLowerCase())
    : null;
  const source = exactMed ? exactMed.name : trimmed;

  // 1. Liquid concentration pattern: e.g. "250 mg/5 mL", "15mg/5mL", "150mg/3mL", "25mg/mL",
  //    "200mg/100mg/5mL", "250 mcg/mL", "100IU/ml", "1g/4 ml"
  const concMatch = source.match(
    /((?:\d+(?:\.\d+)?(?:\s*\+\s*\d+(?:\.\d+)?)?\s*(?:mg|mcg|g|iu|i\.u\.|meq)?\s*(?:\/|\+)\s*)*\d+(?:\.\d+)?)\s*(mg|mcg|g|iu|i\.u\.|meq)\s*\/\s*(\d+(?:\.\d+)?)?\s*(ml|mL)(?=\b|[\s,()/]|$)/i
  );
  if (concMatch) {
    const rawMassExpr = concMatch[1].replace(/\s+/g, '');
    const massUnit = normalizeMassUnit(concMatch[2]);
    const mlPerDose = cleanNum(concMatch[3] || '1');
    const rawUnitLabel = concMatch[2].replace(/\./g, '');

    const isMultiComponent = /[\/+]/.test(rawMassExpr);
    const units = [];
    const valuesByUnit = {};

    if (massUnit !== 'custom') {
      units.push(massUnit);
      valuesByUnit[massUnit] = isMultiComponent
        ? `${rawMassExpr}${massUnit}`
        : cleanNum(rawMassExpr);
    } else {
      units.push('custom');
      valuesByUnit.custom = `${rawMassExpr} ${rawUnitLabel}`;
    }

    units.push('ml');
    valuesByUnit.ml = mlPerDose;

    const defaultUnit = units[0];
    return {
      matched: Boolean(exactMed),
      units,
      valuesByUnit,
      defaultUnit,
      defaultDosage: valuesByUnit[defaultUnit],
    };
  }

  // 2. Dual combo strength + explicit volume: e.g. "Salbutamol + Ipratropium 2.5mg/500mcg, 2.5 ml",
  //    "Vitamin B1 + B6 + B12 100mg/100mg/1mg, 3 ml"
  const dualUnitCombo = source.match(
    /(\d+(?:\.\d+)?\s*(?:mg|mcg|g|iu|i\.u\.)(?:\s*(?:\+|\/)\s*\d+(?:\.\d+)?\s*(?:mg|mcg|g|iu|i\.u\.))+).*?,\s*(\d+(?:\.\d+)?)\s*ml(?=\b|[\s,()/]|$)/i
  );
  if (dualUnitCombo) {
    return {
      matched: Boolean(exactMed),
      units: ['custom', 'ml'],
      valuesByUnit: {
        custom: dualUnitCombo[1].replace(/\s+/g, ''),
        ml: cleanNum(dualUnitCombo[2]),
      },
      defaultUnit: 'custom',
      defaultDosage: dualUnitCombo[1].replace(/\s+/g, ''),
    };
  }

  // 3. Single mass (including I.U.) + comma volume: e.g. "Bibasic Isophane Insulin 70/30, 100 I.U., 10 mL"
  const massCommaMl = source.match(
    /\b(\d+(?:\.\d+)?)\s*(mg|mcg|g|i\.u\.|iu).*?,\s*(\d+(?:\.\d+)?)\s*ml(?=\b|[\s,()/]|$)/i
  );
  if (massCommaMl) {
    const massUnit = normalizeMassUnit(massCommaMl[2]);
    const massVal = cleanNum(massCommaMl[1]);
    const mlVal = cleanNum(massCommaMl[3]);
    return {
      matched: Boolean(exactMed),
      units: [massUnit, 'ml'],
      valuesByUnit: {
        [massUnit]: massVal,
        ml: mlVal,
      },
      defaultUnit: massUnit,
      defaultDosage: massVal,
    };
  }

  // 4. Multi-component solid combination pattern: e.g. "50mg/5mg", "4g/500mg", "250 mg + 125 mg"
  const comboMatch = source.match(
    /(\d+(?:\.\d+)?\s*(?:mg|mcg|g|iu|i\.u\.)(?:\s*(?:\+|\/)\s*\d+(?:\.\d+)?\s*(?:mg|mcg|g|iu|i\.u\.))+)/i
  );
  if (comboMatch) {
    const formattedCombo = comboMatch[1].replace(/\s+/g, ' ').trim();
    return {
      matched: Boolean(exactMed),
      units: ['custom'],
      valuesByUnit: { custom: formattedCombo },
      defaultUnit: 'custom',
      defaultDosage: formattedCombo,
    };
  }

  // 5. IV Fluids with liter notation: e.g. "1 liter", "1L"
  const literMatch = source.match(/\b(\d+(?:\.\d+)?)\s*(?:liter|liters|L)(?=\b|[\s,()/]|$)/i);
  if (literMatch && /I\.V\.\s*Fluids/i.test(source)) {
    const mlVal = String(Math.round(parseFloat(literMatch[1]) * 1000));
    return {
      matched: Boolean(exactMed),
      units: ['ml'],
      valuesByUnit: { ml: mlVal },
      defaultUnit: 'ml',
      defaultDosage: mlVal,
    };
  }

  // 6. Standard single strength: e.g. "100mg", "1.5g", "75mcg", "1500 I.U.", "100 micrograms", "0.5ml"
  const singleMatch = source.match(/\b(\d+(?:\.\d+)?)\s*(mg|mcg|micrograms?|g|i\.u\.|iu|ml)(?=\b|[\s,()/]|$)/i);
  if (singleMatch) {
    const val = cleanNum(singleMatch[1]);
    const unit = normalizeMassUnit(singleMatch[2]);
    if (unit !== 'custom') {
      return {
        matched: Boolean(exactMed),
        units: [unit],
        valuesByUnit: { [unit]: val },
        defaultUnit: unit,
        defaultDosage: val,
      };
    }
  }

  // 7. Fallback for entries without numeric strength
  return {
    matched: Boolean(exactMed),
    units: ALL_DOSAGE_UNITS,
    valuesByUnit: {},
    defaultUnit: 'mg',
    defaultDosage: '',
  };
}
