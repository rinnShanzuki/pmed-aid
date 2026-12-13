import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { getAllowedNurseActivityContexts, getManilaShiftNow, isChargeNurseUser, parseNurseRoles } from '../../utils/nurseRole';

export default function PatientActivityLogsScreen({ route, navigation }: any) {
  const { admission } = route?.params || {};
  const { user } = useAuth();
  const roles = parseNurseRoles(user?.staff_position);
  const isCharge = isChargeNurseUser(user);
  const canMed = isCharge || roles.includes('Medication Nurse');
  const canNA = isCharge || roles.includes('Nurse Attendant');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState<any[]>([]);
  const [tab, setTab] = useState<'log' | 'history'>('log');
  const [activityType, setActivityType] = useState<string>(canMed ? 'antibiotic_injection' : 'vital_signs');

  // Medication Slip
  const [medName, setMedName] = useState('');
  const [medRoute, setMedRoute] = useState('IV Push');
  const [medNotes, setMedNotes] = useState('');

  // IV Fluid Sheet
  const [bottleNo, setBottleNo] = useState('1');
  const [ivFluid, setIvFluid] = useState('D5LR 1L');
  const [ivVolume, setIvVolume] = useState('1000 mL');
  const [ivRate, setIvRate] = useState('30 gtts/min');
  const [ivDurationNum, setIvDurationNum] = useState('8');
  const [ivDurationUnit, setIvDurationUnit] = useState<'hr' | 'mins' | 'secs'>('hr');
  const [ivTimeStarted, setIvTimeStarted] = useState('');
  const [ivConsumedNum, setIvConsumedNum] = useState('');
  const [ivConsumedUnit, setIvConsumedUnit] = useState<'hr' | 'mins' | 'secs'>('hr');

  // Vital Signs & I/O
  const [bp, setBp] = useState('');
  const [pr, setPr] = useState('');
  const [rr, setRr] = useState('');
  const [temp, setTemp] = useState('');
  const [o2Sat, setO2Sat] = useState('');
  const [weight, setWeight] = useState('');
  const [diet, setDiet] = useState('');
  const [intakeOral, setIntakeOral] = useState('');
  const [intakeIv, setIntakeIv] = useState('');
  const [outputUrine, setOutputUrine] = useState('');
  const [outputStool, setOutputStool] = useState('');
  const [outputEmesis, setOutputEmesis] = useState('');

  const fetchLogs = useCallback(async () => {
    if (!admission?.id) return;
    try {
      setLoading(true);
      const { data } = await api.get('/nursing-activities', {
        params: { admission_id: admission.id },
      });
      const all = data?.data || [];
      const allowed = getAllowedNurseActivityContexts(user);
      const filtered = isCharge
        ? all
        : all.filter((l: any) => allowed.includes(l.staff_role_context));
      setLogs(filtered);
    } catch (err) {
      console.error('PatientActivityLogs fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [admission?.id, isCharge, user]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleSave = async () => {
    if (!admission?.id) return;
    setSaving(true);
    try {
      const shift = getManilaShiftNow();
      let title = '';
      let details: any = {};
      let notes = '';

      if (activityType === 'antibiotic_injection' || activityType === 'oral_medication') {
        if (!medName.trim()) {
          Alert.alert('Required', 'Please enter medication & dosage.');
          setSaving(false);
          return;
        }
        title = medName.trim();
        details = { medication: medName.trim(), route_or_site: medRoute };
        notes = medNotes.trim();
      } else if (activityType === 'iv_fluid_start' || activityType === 'iv_fluid_replace') {
        title = `Bot. #${bottleNo || '1'} ${ivFluid} (${ivDurationNum}${ivDurationUnit})`;
        details = {
          bottle_no: bottleNo,
          fluid: ivFluid,
          volume: ivVolume,
          rate: ivRate,
          target_hours: `${ivDurationNum} ${ivDurationUnit}`,
          time_started: ivTimeStarted || new Date().toTimeString().slice(0, 5),
          time_consumed: ivConsumedNum ? `${ivConsumedNum} ${ivConsumedUnit}` : '',
        };
      } else {
        title = `V/S BP:${bp || '—'} T:${temp || '—'}`;
        details = {
          bp, pr, rr, temp, o2_sat: o2Sat, weight, diet,
          intake_oral: intakeOral, intake_iv: intakeIv,
          output_urine: outputUrine, output_stool: outputStool, output_emesis: outputEmesis,
        };
      }

      await api.post('/nursing-activities', {
        admission_id: admission.id,
        patient_id: admission.patient_id || admission.patient?.id,
        activity_type: activityType,
        shift,
        title,
        details,
        notes,
      });
      Alert.alert('Logged', 'Nursing activity recorded.');
      setMedName('');
      setMedNotes('');
      await fetchLogs();
      setTab('history');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to record activity.');
    } finally {
      setSaving(false);
    }
  };

  if (!admission) {
    return (
      <View style={styles.center}>
        <Text style={{ color: '#64748b' }}>No admission selected.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginBottom: 8 }}>
          <Text style={{ color: '#3b82f6', fontWeight: '700' }}>← Back to Ward Patients</Text>
        </TouchableOpacity>
        <Text style={styles.patName}>{admission.patient?.first_name} {admission.patient?.last_name}</Text>
        <Text style={styles.patMeta}>
          {admission.room?.room_number || 'Ward'}{admission.bed?.bed_number ? ` • ${admission.bed.bed_number}` : ''} • {admission.diagnosis || 'Admitted'}
        </Text>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity onPress={() => setTab('log')} style={[styles.tabBtn, tab === 'log' && styles.tabBtnActive]}>
          <Text style={[styles.tabText, tab === 'log' && styles.tabTextActive]}>Log Activity</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setTab('history')} style={[styles.tabBtn, tab === 'history' && styles.tabBtnActive]}>
          <Text style={[styles.tabText, tab === 'history' && styles.tabTextActive]}>View Logs ({logs.length})</Text>
        </TouchableOpacity>
      </View>

      {tab === 'log' ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Select Activity Form</Text>
          <View style={styles.chipRow}>
            {canMed && (
              <TouchableOpacity
                onPress={() => setActivityType('antibiotic_injection')}
                style={[styles.chip, activityType === 'antibiotic_injection' && styles.chipActive]}
              >
                <Text style={[styles.chipText, activityType === 'antibiotic_injection' && styles.chipTextActive]}>
                  Medication Slip
                </Text>
              </TouchableOpacity>
            )}
            {canNA && (
              <>
                <TouchableOpacity
                  onPress={() => setActivityType('iv_fluid_start')}
                  style={[styles.chip, activityType === 'iv_fluid_start' && styles.chipActive]}
                >
                  <Text style={[styles.chipText, activityType === 'iv_fluid_start' && styles.chipTextActive]}>
                    IV Fluid (Swero)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setActivityType('vital_signs')}
                  style={[styles.chip, activityType === 'vital_signs' && styles.chipActive]}
                >
                  <Text style={[styles.chipText, activityType === 'vital_signs' && styles.chipTextActive]}>
                    Vital Signs &amp; I/O
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          {(activityType === 'antibiotic_injection' || activityType === 'oral_medication') && (
            <>
              <TextInput style={styles.input} placeholder="Medication & Dosage (e.g. Ceftriaxone 1g)" value={medName} onChangeText={setMedName} />
              <TextInput style={styles.input} placeholder="Route / Site (e.g. IV Push, Right Arm)" value={medRoute} onChangeText={setMedRoute} />
              <TextInput style={styles.input} placeholder="Remarks / ANST (-)" value={medNotes} onChangeText={setMedNotes} />
            </>
          )}

          {(activityType === 'iv_fluid_start' || activityType === 'iv_fluid_replace') && (
            <>
              <TextInput style={styles.input} placeholder="Bottle No. (e.g. 1)" value={bottleNo} onChangeText={setBottleNo} />
              <TextInput style={styles.input} placeholder="IV Fluid (e.g. D5LR 1L)" value={ivFluid} onChangeText={setIvFluid} />
              <TextInput style={styles.input} placeholder="Volume (e.g. 1000 mL)" value={ivVolume} onChangeText={setIvVolume} />
              <TextInput style={styles.input} placeholder="Drip Rate (e.g. 30 gtts/min)" value={ivRate} onChangeText={setIvRate} />
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TextInput style={[styles.input, { flex: 1, marginBottom: 0 }]} placeholder="Duration (number)" keyboardType="numeric" value={ivDurationNum} onChangeText={setIvDurationNum} />
                {(['hr', 'mins', 'secs'] as const).map((u) => (
                  <TouchableOpacity key={u} onPress={() => setIvDurationUnit(u)} style={[styles.chip, ivDurationUnit === u && styles.chipActive]}>
                    <Text style={[styles.chipText, ivDurationUnit === u && styles.chipTextActive]}>{u}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput style={styles.input} placeholder="Time Started (HH:MM)" value={ivTimeStarted} onChangeText={setIvTimeStarted} />
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TextInput style={[styles.input, { flex: 1, marginBottom: 0 }]} placeholder="Time Consumed (number)" keyboardType="numeric" value={ivConsumedNum} onChangeText={setIvConsumedNum} />
                {(['hr', 'mins', 'secs'] as const).map((u) => (
                  <TouchableOpacity key={u} onPress={() => setIvConsumedUnit(u)} style={[styles.chip, ivConsumedUnit === u && styles.chipActive]}>
                    <Text style={[styles.chipText, ivConsumedUnit === u && styles.chipTextActive]}>{u}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {activityType === 'vital_signs' && (
            <>
              <TextInput style={styles.input} placeholder="BP (e.g. 120/80)" value={bp} onChangeText={setBp} />
              <TextInput style={styles.input} placeholder="PR / HR (bpm)" value={pr} onChangeText={setPr} />
              <TextInput style={styles.input} placeholder="RR (cpm)" value={rr} onChangeText={setRr} />
              <TextInput style={styles.input} placeholder="Temp (°C)" value={temp} onChangeText={setTemp} />
              <TextInput style={styles.input} placeholder="O2 Sat (%)" value={o2Sat} onChangeText={setO2Sat} />
              <TextInput style={styles.input} placeholder="Weight (kg)" value={weight} onChangeText={setWeight} />
              <TextInput style={styles.input} placeholder="Diet (e.g. Soft Diet / DAT)" value={diet} onChangeText={setDiet} />
              <TextInput style={styles.input} placeholder="Intake Oral / IV (mL)" value={intakeOral} onChangeText={setIntakeOral} />
              <TextInput style={styles.input} placeholder="IV Intake (mL)" value={intakeIv} onChangeText={setIntakeIv} />
              <TextInput style={styles.input} placeholder="Urine Output (mL)" value={outputUrine} onChangeText={setOutputUrine} />
              <TextInput style={styles.input} placeholder="Stool / Emesis" value={outputStool} onChangeText={(v) => { setOutputStool(v); setOutputEmesis('0'); }} />
            </>
          )}

          <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
            <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Log Activity'}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recorded Care Logs ({logs.length})</Text>
          {loading ? (
            <ActivityIndicator size="small" color="#3b82f6" />
          ) : logs.length === 0 ? (
            <Text style={{ color: '#94a3b8', textAlign: 'center', paddingVertical: 20 }}>No logs available for your active role.</Text>
          ) : (
            logs.map((l) => (
              <View key={l.id} style={styles.logItem}>
                <Text style={styles.logTitle}>{l.title || l.activity_type}</Text>
                <Text style={styles.logMeta}>
                  {l.performedBy?.first_name} {l.performedBy?.last_name} • {l.shift} • {new Date(l.performed_at || l.created_at).toLocaleString()}
                </Text>
                {!!l.notes && <Text style={styles.logNotes}>{l.notes}</Text>}
              </View>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 14, paddingBottom: 32, gap: 12 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  patName: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  patMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, backgroundColor: '#e2e8f0', alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#3b82f6' },
  tabText: { fontWeight: '700', color: '#475569', fontSize: 13 },
  tabTextActive: { color: '#fff' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 12 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1' },
  chipActive: { backgroundColor: '#eff6ff', borderColor: '#3b82f6' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#1d4ed8' },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, fontSize: 13, marginBottom: 10, backgroundColor: '#fff', color: '#0f172a' },
  saveBtn: { backgroundColor: '#10b981', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  logItem: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  logTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  logMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  logNotes: { fontSize: 12, color: '#334155', marginTop: 4 },
});
