import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, RefreshControl,
} from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { NURSE_SHIFTS, getManilaShiftNow, getManilaShiftCountdown } from '../../utils/nurseRole';

export default function DoctorScheduleScreen({ route }: any) {
  const { user } = useAuth();
  const isDoctor = user?.role === 'doctor' && !route?.params?.readOnly;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [todaySchedules, setTodaySchedules] = useState<any[]>([]);
  const [selectedShift, setSelectedShift] = useState<'morning' | 'afternoon' | 'night'>(getManilaShiftNow());
  const [countdown, setCountdown] = useState(getManilaShiftCountdown());

  useEffect(() => {
    const t = setInterval(() => setCountdown(getManilaShiftCountdown()), 1000);
    return () => clearInterval(t);
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const [allRes, todayRes] = await Promise.all([
        api.get('/doctor-schedules'),
        api.get('/doctor-schedules/today'),
      ]);
      setSchedules(allRes.data?.data || []);
      setTodaySchedules(todayRes.data?.data || []);
    } catch (err) {
      console.error('DoctorSchedule fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleActivateToday = async () => {
    setSaving(true);
    try {
      await api.post('/doctor-schedules/activate-today', { shift: selectedShift });
      await fetchData();
      Alert.alert('On Duty', `Your doctor duty is active (${selectedShift} shift).`);
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to activate duty.');
    } finally {
      setSaving(false);
    }
  };

  const onDutyToday = todaySchedules.filter((s) => s.status === 'on_duty' || s.status === 'available');

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
    >
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { borderLeftColor: '#10b981' }]}>
          <Text style={styles.statLabel}>DOCTORS ON SHIFT</Text>
          <Text style={styles.statVal}>{onDutyToday.length}</Text>
          <Text style={styles.statSub}>Active attending physicians today</Text>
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

      {isDoctor && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>My Duty Activation</Text>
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
          <TouchableOpacity style={styles.primaryBtn} onPress={handleActivateToday} disabled={saving}>
            <Text style={styles.primaryBtnText}>Activate Duty Today</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Doctor Duty Roster ({schedules.length})</Text>
        {schedules.length === 0 ? (
          <Text style={styles.empty}>No doctor schedules found.</Text>
        ) : (
          schedules.slice(0, 30).map((s) => (
            <View key={s.id} style={styles.rosterItem}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rosterName}>
                  Dr. {s.doctor?.first_name} {s.doctor?.last_name}
                </Text>
                <Text style={styles.rosterMeta}>
                  {s.duty_date} • {String(s.shift || 'morning').toUpperCase()}
                </Text>
              </View>
              <View style={[styles.statusPill, s.status === 'on_duty' || s.status === 'available' ? styles.pillGreen : styles.pillGray]}>
                <Text style={[styles.pillText, s.status === 'on_duty' || s.status === 'available' ? { color: '#047857' } : { color: '#475569' }]}>
                  {String(s.status || 'scheduled').replace('_', ' ')}
                </Text>
              </View>
            </View>
          ))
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
  statCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, borderLeftWidth: 4, borderWidth: 1, borderColor: '#e2e8f0' },
  statLabel: { fontSize: 11, fontWeight: '700', color: '#64748b', letterSpacing: 0.5 },
  statVal: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginTop: 2 },
  statSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#e2e8f0' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1' },
  chipActive: { backgroundColor: '#ecfdf5', borderColor: '#10b981' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#047857' },
  primaryBtn: { backgroundColor: '#10b981', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  empty: { color: '#94a3b8', textAlign: 'center', paddingVertical: 20 },
  rosterItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', gap: 8 },
  rosterName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  rosterMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillGreen: { backgroundColor: '#d1fae5' },
  pillGray: { backgroundColor: '#f1f5f9' },
  pillText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
});
