import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, RefreshControl,
} from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import {
  NURSE_DUTY_ROLES,
  NURSE_SHIFTS,
  getManilaShiftNow,
  getManilaShiftCountdown,
  parseNurseRoles,
} from '../../utils/nurseRole';

export default function NurseScheduleScreen({ route }: any) {
  const { user, refreshUser } = useAuth();
  const isNurse = user?.role === 'nurse' && !route?.params?.readOnly;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [todaySchedules, setTodaySchedules] = useState<any[]>([]);
  const [selectedShift, setSelectedShift] = useState<'morning' | 'afternoon' | 'night'>(getManilaShiftNow());
  const [selectedRoles, setSelectedRoles] = useState<string[]>(() => {
    const parsed = parseNurseRoles(user?.staff_position);
    return parsed.length > 0 ? parsed : ['Medication Nurse'];
  });
  const [countdown, setCountdown] = useState(getManilaShiftCountdown());

  useEffect(() => {
    const t = setInterval(() => setCountdown(getManilaShiftCountdown()), 1000);
    return () => clearInterval(t);
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const [allRes, todayRes] = await Promise.all([
        api.get('/nurse-schedules'),
        api.get('/nurse-schedules/today'),
      ]);
      setSchedules(allRes.data?.data || []);
      setTodaySchedules(todayRes.data?.data || []);
    } catch (err) {
      console.error('NurseSchedule fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleActivateDuty = async () => {
    if (selectedRoles.length === 0) {
      Alert.alert('Select Role', 'Please select at least one duty role.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/nurse-schedules/activate-today', {
        shift: selectedShift,
        duty_roles: selectedRoles,
      });
      await refreshUser();
      await fetchData();
      Alert.alert('Duty Activated', `Active as ${selectedRoles.join(' + ')} (${selectedShift} shift).`);
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to activate duty.');
    } finally {
      setSaving(false);
    }
  };

  const myToday = todaySchedules.find((s) => Number(s.nurse_id) === Number(user?.id));

  const handleEndDuty = async () => {
    if (!myToday?.id) return;
    setSaving(true);
    try {
      await api.put(`/nurse-schedules/${myToday.id}/status`, { status: 'completed' });
      await refreshUser();
      await fetchData();
      Alert.alert('Duty Ended', 'Your shift status has been marked completed.');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to end duty.');
    } finally {
      setSaving(false);
    }
  };

  const onDutyToday = todaySchedules.filter((s) => s.status === 'on_duty');
  const chargeCount = onDutyToday.filter((s) => parseNurseRoles(s.duty_roles || s.nurse?.staff_position).includes('Charge Nurse')).length;
  const medCount = onDutyToday.filter((s) => parseNurseRoles(s.duty_roles || s.nurse?.staff_position).includes('Medication Nurse')).length;
  const naCount = onDutyToday.filter((s) => parseNurseRoles(s.duty_roles || s.nurse?.staff_position).includes('Nurse Attendant')).length;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
    >
      {/* Shift Stat Cards */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { borderLeftColor: '#10b981' }]}>
          <Text style={styles.statLabel}>NURSES ON DUTY</Text>
          <Text style={styles.statVal}>{onDutyToday.length}</Text>
          <Text style={styles.statSub}>CN: {chargeCount} • MN: {medCount} • NA: {naCount}</Text>
        </View>
        <View style={[styles.statCard, { borderLeftColor: '#3b82f6' }]}>
          <Text style={styles.statLabel}>CURRENT SHIFT</Text>
          <Text style={[styles.statVal, { fontSize: 16 }]}>{countdown.currentLabel}</Text>
          <Text style={styles.statSub}>{countdown.currentHours}</Text>
        </View>
        <View style={[styles.statCard, { borderLeftColor: '#f59e0b' }]}>
          <Text style={styles.statLabel}>NEXT SHIFT IN</Text>
          <Text style={[styles.statVal, { fontSize: 18, color: '#d97706' }]}>{countdown.countdownText}</Text>
          <Text style={styles.statSub}>Next: {countdown.nextLabel}</Text>
        </View>
      </View>

      {/* Duty Role Activation (Nurses only) */}
      {isNurse && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>My Shift &amp; Role Activation</Text>
          <Text style={styles.cardSub}>Select your active shift and role(s) for today:</Text>

          <View style={styles.chipRow}>
            {NURSE_SHIFTS.map((sh) => (
              <TouchableOpacity
                key={sh.value}
                onPress={() => setSelectedShift(sh.value as any)}
                style={[styles.chip, selectedShift === sh.value && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedShift === sh.value && styles.chipTextActive]}>
                  {sh.shortLabel}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {NURSE_DUTY_ROLES.map((r) => {
            const active = selectedRoles.includes(r.value);
            return (
              <TouchableOpacity
                key={r.value}
                onPress={() => toggleRole(r.value)}
                style={[styles.roleRow, active && styles.roleRowActive]}
              >
                <View style={[styles.checkbox, active && styles.checkboxActive]}>
                  {active && <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>✓</Text>}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roleTitle}>{r.label}</Text>
                  <Text style={styles.roleDesc}>{r.description}</Text>
                </View>
              </TouchableOpacity>
            );
          })}

          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
              onPress={handleActivateDuty}
              disabled={saving}
            >
              <Text style={styles.primaryBtnText}>
                {myToday?.status === 'on_duty' ? 'Update Active Duty / Roles' : 'Activate Duty Today'}
              </Text>
            </TouchableOpacity>
            {myToday?.status === 'on_duty' && (
              <TouchableOpacity style={styles.outlineBtn} onPress={handleEndDuty} disabled={saving}>
                <Text style={styles.outlineBtnText}>End Duty</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* Roster List */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Nurse Duty Roster ({schedules.length})</Text>
        {schedules.length === 0 ? (
          <Text style={styles.empty}>No nurse schedules found.</Text>
        ) : (
          schedules.slice(0, 30).map((s) => {
            const roles = parseNurseRoles(s.duty_roles || s.nurse?.staff_position);
            return (
              <View key={s.id} style={styles.rosterItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rosterName}>
                    {s.nurse?.first_name} {s.nurse?.last_name}
                  </Text>
                  <Text style={styles.rosterMeta}>
                    {s.duty_date} • {s.shift?.toUpperCase()} {roles.length ? `• ${roles.join(', ')}` : ''}
                  </Text>
                </View>
                <View style={[styles.statusPill, s.status === 'on_duty' ? styles.pillGreen : styles.pillGray]}>
                  <Text style={[styles.pillText, s.status === 'on_duty' ? { color: '#047857' } : { color: '#475569' }]}>
                    {String(s.status || 'scheduled').replace('_', ' ')}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 14, paddingBottom: 32, gap: 14 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  statsRow: { gap: 10 },
  statCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 14, borderLeftWidth: 4,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  statLabel: { fontSize: 11, fontWeight: '700', color: '#64748b', letterSpacing: 0.5 },
  statVal: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginTop: 2 },
  statSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 4 },
  cardSub: { fontSize: 13, color: '#64748b', marginBottom: 12 },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8,
    backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1',
  },
  chipActive: { backgroundColor: '#eff6ff', borderColor: '#3b82f6' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#1d4ed8' },
  roleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12,
    borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 8, backgroundColor: '#f8fafc',
  },
  roleRowActive: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
  checkbox: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: '#94a3b8',
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff',
  },
  checkboxActive: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  roleTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  roleDesc: { fontSize: 12, color: '#64748b', marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  primaryBtn: { flex: 1, backgroundColor: '#10b981', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  outlineBtn: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' },
  outlineBtnText: { color: '#334155', fontWeight: '600', fontSize: 13 },
  empty: { color: '#94a3b8', textAlign: 'center', paddingVertical: 20 },
  rosterItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', gap: 8,
  },
  rosterName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  rosterMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillGreen: { backgroundColor: '#d1fae5' },
  pillGray: { backgroundColor: '#f1f5f9' },
  pillText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
});
