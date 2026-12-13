import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, Alert, RefreshControl,
} from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { getManilaShiftNow, isChargeNurseUser } from '../../utils/nurseRole';

export default function ShiftEndorsementScreen() {
  const { user } = useAuth();
  const canSignOff = isChargeNurseUser(user) || user?.role === 'doctor' || user?.role === 'admin';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [census, setCensus] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [selectedAdmissionId, setSelectedAdmissionId] = useState<number | null>(null);
  const [darData, setDarData] = useState('');
  const [darAssessment, setDarAssessment] = useState('');
  const [darResult, setDarResult] = useState('');
  const [signOffNotes, setSignOffNotes] = useState('');

  const fetchEndorsement = useCallback(async () => {
    try {
      const { data } = await api.get('/nursing-activities/shift-endorsement');
      const d = data?.data || {};
      const admList = d.admissions || d.census || [];
      setCensus(admList);
      setActivities(d.activities || d.recentActivities || []);
      if (admList.length > 0 && !selectedAdmissionId) {
        setSelectedAdmissionId(admList[0].id);
      }
    } catch (err) {
      console.error('ShiftEndorsement fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedAdmissionId]);

  useEffect(() => {
    fetchEndorsement();
  }, [fetchEndorsement]);

  const handleSubmitDar = async () => {
    if (!selectedAdmissionId) {
      Alert.alert('Select Patient', 'No active admitted patient selected.');
      return;
    }
    if (!darData.trim() && !darAssessment.trim() && !darResult.trim()) {
      Alert.alert('Required', 'Please fill at least one DAR field (Data, Assessment, or Result).');
      return;
    }
    setSubmitting(true);
    try {
      const adm = census.find((a) => a.id === selectedAdmissionId);
      const shift = getManilaShiftNow();
      await api.post('/nursing-activities', {
        admission_id: selectedAdmissionId,
        patient_id: adm?.patient_id || adm?.patient?.id,
        activity_type: 'dar_note',
        shift,
        title: `Nurse's Note (DAR • ${shift})`,
        details: { data: darData.trim(), assessment: darAssessment.trim(), result: darResult.trim() },
        notes: `${darData.trim()} | ${darAssessment.trim()} | ${darResult.trim()}`,
      });
      setDarData('');
      setDarAssessment('');
      setDarResult('');
      await fetchEndorsement();
      Alert.alert('Saved', 'DAR Note logged for shift endorsement.');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to log DAR note.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOff = async () => {
    setSubmitting(true);
    try {
      const shift = getManilaShiftNow();
      await api.post('/nursing-activities/shift-endorsement/sign-off', {
        shift,
        notes: signOffNotes.trim() || `Shift endorsement signed off (${census.length} active patients).`,
      });
      setSignOffNotes('');
      await fetchEndorsement();
      Alert.alert('Signed Off', 'Shift endorsement completed.');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to sign off shift.');
    } finally {
      setSubmitting(false);
    }
  };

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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchEndorsement(); }} />}
    >
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ward Census ({census.length} Admitted)</Text>
        {census.length === 0 ? (
          <Text style={styles.empty}>No active inpatients in ward.</Text>
        ) : (
          census.map((a) => (
            <TouchableOpacity
              key={a.id}
              onPress={() => setSelectedAdmissionId(a.id)}
              style={[styles.censusRow, selectedAdmissionId === a.id && styles.censusRowActive]}
            >
              <Text style={styles.censusName}>{a.patient?.first_name} {a.patient?.last_name}</Text>
              <Text style={styles.censusMeta}>
                {a.room?.room_number || 'Ward'}{a.bed?.bed_number ? ` • ${a.bed.bed_number}` : ''} • {a.diagnosis || 'No diagnosis'}
              </Text>
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* DAR Nurse's Note Form (moved to Shift Endorsement) */}
      {census.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Nurse&apos;s Note (DAR Format)</Text>
          <TextInput style={styles.input} placeholder="D — Data (observations/vitals)..." value={darData} onChangeText={setDarData} multiline />
          <TextInput style={styles.input} placeholder="A — Assessment / Action..." value={darAssessment} onChangeText={setDarAssessment} multiline />
          <TextInput style={styles.input} placeholder="R — Result / Response..." value={darResult} onChangeText={setDarResult} multiline />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmitDar} disabled={submitting}>
            <Text style={styles.primaryBtnText}>Record DAR Note</Text>
          </TouchableOpacity>
        </View>
      )}

      {canSignOff && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Charge Nurse Shift Sign-Off</Text>
          <TextInput
            style={styles.input}
            placeholder="Endorsement remarks for incoming shift..."
            value={signOffNotes}
            onChangeText={setSignOffNotes}
            multiline
          />
          <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: '#7c3aed' }]} onPress={handleSignOff} disabled={submitting}>
            <Text style={styles.primaryBtnText}>Sign Off Shift Endorsement</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recent Shift Care &amp; Endorsement Logs ({activities.length})</Text>
        {activities.length === 0 ? (
          <Text style={styles.empty}>No activity logs for this shift yet.</Text>
        ) : (
          activities.slice(0, 20).map((act) => (
            <View key={act.id} style={styles.logItem}>
              <Text style={styles.logTitle}>{act.title || act.activity_type}</Text>
              <Text style={styles.logMeta}>
                {act.patient?.first_name} {act.patient?.last_name} • {act.performedBy?.first_name} {act.performedBy?.last_name} ({act.shift})
              </Text>
              {!!act.notes && <Text style={styles.logNotes}>{act.notes}</Text>}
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
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#e2e8f0' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  censusRow: { padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 8 },
  censusRowActive: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
  censusName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  censusMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  input: {
    borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10,
    fontSize: 13, marginBottom: 10, minHeight: 46, backgroundColor: '#fff', color: '#0f172a',
  },
  primaryBtn: { backgroundColor: '#3b82f6', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  empty: { color: '#94a3b8', textAlign: 'center', paddingVertical: 16 },
  logItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  logTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  logMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  logNotes: { fontSize: 12, color: '#334155', marginTop: 4 },
});
