import { Check } from 'lucide-react';
import { NURSE_DUTY_ROLES, parseNurseRoles } from '../../utils/nurseRole';

export function getRoleColors(role) {
  if (role === 'Charge Nurse') {
    return { bg: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed', border: 'rgba(139, 92, 246, 0.35)' };
  }
  if (role === 'Nurse Attendant' || role === 'Nursing Attendant') {
    return { bg: 'rgba(16, 185, 129, 0.14)', color: '#059669', border: 'rgba(16, 185, 129, 0.35)' };
  }
  return { bg: 'rgba(59, 130, 246, 0.14)', color: '#2563eb', border: 'rgba(59, 130, 246, 0.35)' };
}

export function NurseRoleBadges({ roles, fallback = null, emptyLabel = '—' }) {
  const list = parseNurseRoles(roles?.length ? roles : fallback);
  if (list.length === 0) return <span style={{ color: '#94a3b8', fontSize: '0.76rem' }}>{emptyLabel}</span>;
  return (
    <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
      {list.map((role) => {
        const c = getRoleColors(role);
        return (
          <span
            key={role}
            style={{
              display: 'inline-block',
              padding: '3px 9px',
              borderRadius: 999,
              fontSize: '0.73rem',
              fontWeight: 700,
              background: c.bg,
              color: c.color,
              border: `1px solid ${c.border}`,
              whiteSpace: 'nowrap',
            }}
          >
            {role}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Multi-select role toggle pills allowing 1, 2, or all 3 shift roles:
 * Medication Nurse | Nurse Attendant | Charge Nurse
 */
export default function NurseRolePicker({ value = [], onChange, compact = false }) {
  const selected = parseNurseRoles(value);

  function toggleRole(roleValue) {
    const exists = selected.includes(roleValue);
    let next;
    if (exists) {
      if (selected.length <= 1) return; // Keep at least 1 role selected
      next = selected.filter((r) => r !== roleValue);
    } else {
      next = [...selected, roleValue];
    }
    onChange(next);
  }

  return (
    <div style={{ display: 'flex', gap: compact ? 6 : 8, flexWrap: 'wrap' }}>
      {NURSE_DUTY_ROLES.map((r) => {
        const active = selected.includes(r.value);
        const c = getRoleColors(r.value);
        return (
          <button
            key={r.value}
            type="button"
            onClick={() => toggleRole(r.value)}
            title={r.description}
            aria-pressed={active}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: compact ? '6px 10px' : '8px 12px',
              borderRadius: 8,
              fontSize: compact ? '0.78rem' : '0.83rem',
              fontWeight: active ? 700 : 500,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              background: active ? c.bg : 'var(--input-bg, transparent)',
              color: active ? c.color : 'var(--admin-text-muted, #64748b)',
              border: `1px solid ${active ? c.border : 'var(--admin-card-border, #cbd5e1)'}`,
            }}
          >
            <span style={{
              width: 15,
              height: 15,
              borderRadius: 4,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: active ? c.color : 'transparent',
              border: `1.5px solid ${active ? c.color : '#94a3b8'}`,
              color: '#fff',
            }}>
              {active && <Check size={11} strokeWidth={3} />}
            </span>
            {r.label}
          </button>
        );
      })}
    </div>
  );
}
