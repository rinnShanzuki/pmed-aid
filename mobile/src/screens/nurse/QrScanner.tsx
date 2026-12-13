import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Alert, ScrollView, ActivityIndicator } from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { canUseMedicationScanner, getNursePositionLabel, parseNurseRoles } from '../../utils/nurseRole';

export default function QrScanner({ navigation }: any) {
  const { user } = useAuth();
  const [wristbandCode, setWristbandCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);
  const [administeringId, setAdministeringId] = useState<number | null>(null);

  const canScan = canUseMedicationScanner(user);
  const activeRoles = parseNurseRoles(user?.staff_position);

  if (!canScan) {
    return (
      <View style={[styles.container, { justifyContent: 'center', padding: 20 }]}>
        <View style={styles.contentCard}>
          <Text style={styles.title}>QR Scanner Is for Medication Nurse Only</Text>
          <Text style={styles.subtitle}>
            Current role: {activeRoles.length > 0 ? activeRoles.join(' + ') : 'Off Duty'}. Medication wristband scanning is only open when Medication Nurse is selected in My Duty Schedule.
          </Text>
          <TouchableOpacity
            style={[styles.verifyButton, { width: '100%', alignItems: 'center', marginBottom: 10 }]}
            onPress={() => navigation?.navigate('NurseSchedule')}
          >
            <Text style={styles.verifyButtonText}>Go to My Duty Schedule</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.verifyButton, { width: '100%', alignItems: 'center', backgroundColor: '#475569' }]}
            onPress={() => navigation?.navigate('PatientMonitoring')}
          >
            <Text style={styles.verifyButtonText}>Go to Ward Patients</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const handleVerify = async () => {
    const code = wristbandCode.trim();
    if (!code) {
      Alert.alert('Error', 'Please enter or scan a wristband QR code.');
      return;
    }
    setScanning(true);
    try {
      const { data } = await api.post('/qr-codes/scan', { code });
      setScanResult(data.data);
    } catch (err: any) {
      Alert.alert('Scan Failed', err.response?.data?.message || 'QR code not found or inactive.');
    } finally {
      setScanning(false);
    }
  };

  const handleAdminister = async (scheduleId: number) => {
    setAdministeringId(scheduleId);
    try {
      await api.post(`/schedules/${scheduleId}/administer`, {
        qr_code_reference: scanResult?.qr_code?.code || wristbandCode.trim(),
      });
      Alert.alert('Administered', 'Dose logged via wristband QR verification.');
      const { data } = await api.post('/qr-codes/scan', { code: scanResult?.qr_code?.code || wristbandCode.trim() });
      setScanResult(data.data);
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to administer dose.');
    } finally {
      setAdministeringId(null);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Nurse Badge */}
        <View style={styles.nurseBadge}>
          <View style={styles.nurseAvatar}>
            <Text style={styles.nurseInitials}>
              {user?.first_name?.[0]}{user?.last_name?.[0]}
            </Text>
          </View>
          <View style={styles.nurseInfo}>
            <Text style={styles.nurseName}>{user?.first_name} {user?.last_name}</Text>
            <Text style={styles.nurseRole}>{getNursePositionLabel(user)}</Text>
          </View>
        </View>

        {/* Main Content Card */}
        <View style={styles.contentCard}>
          <View style={styles.iconContainer}>
            <View style={styles.cameraIconCircle}>
              <Text style={styles.cameraIcon}>📷</Text>
            </View>
          </View>

          <Text style={styles.title}>Scan QR Code</Text>
          <Text style={styles.subtitle}>
            Point camera at the patient&apos;s wristband QR code.
          </Text>

          <View style={styles.manualInputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Enter wristband QR code (PMED-...)..."
              value={wristbandCode}
              onChangeText={setWristbandCode}
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={styles.verifyButton}
              onPress={handleVerify}
              disabled={scanning}
            >
              {scanning ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.verifyButtonText}>Verify</Text>}
            </TouchableOpacity>
          </View>

          {scanResult && (
            <View style={{ width: '100%', marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#e2e8f0' }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 4 }}>
                {scanResult.patient?.first_name} {scanResult.patient?.last_name}
              </Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                {scanResult.admission?.room?.room_number || 'Ward'}{scanResult.admission?.bed?.bed_number ? ` • ${scanResult.admission.bed.bed_number}` : ''}
              </Text>
              {(scanResult.schedules || []).length === 0 ? (
                <Text style={{ color: '#64748b', fontSize: 13 }}>No scheduled doses found for today.</Text>
              ) : (
                scanResult.schedules.map((s: any) => (
                  <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '700', color: '#0f172a', fontSize: 13 }}>
                        {s.prescriptionItem?.medication_name} {s.prescriptionItem?.dosage}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#64748b' }}>
                        {new Date(s.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {s.status}
                      </Text>
                    </View>
                    {s.status === 'pending' && (
                      <TouchableOpacity
                        style={[styles.verifyButton, { paddingHorizontal: 12, paddingVertical: 8 }]}
                        onPress={() => handleAdminister(s.id)}
                        disabled={administeringId === s.id}
                      >
                        <Text style={styles.verifyButtonText}>{administeringId === s.id ? '...' : 'Administer'}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  nurseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
    alignSelf: 'flex-end',
  },
  nurseAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  nurseInitials: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  nurseInfo: {
    justifyContent: 'center',
  },
  nurseName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  nurseRole: {
    fontSize: 13,
    color: '#64748b',
  },
  contentCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  iconContainer: {
    marginBottom: 24,
  },
  cameraIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#dbeafe',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraIcon: {
    fontSize: 40,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 32,
    paddingHorizontal: 20,
    lineHeight: 20,
  },
  scannerBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    borderStyle: 'dashed',
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32,
    position: 'relative',
    minHeight: 200,
  },
  scannerContent: {
    alignItems: 'center',
  },
  phoneIcon: {
    fontSize: 48,
    marginBottom: 20,
    opacity: 0.3,
  },
  permissionButton: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  permissionButtonText: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '600',
  },
  infoIcon: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoText: {
    fontSize: 14,
    color: '#64748b',
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 32,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e2e8f0',
  },
  dividerText: {
    fontSize: 12,
    color: '#94a3b8',
    fontWeight: '600',
    paddingHorizontal: 16,
  },
  manualInputContainer: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
  },
  input: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0f172a',
  },
  verifyButton: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 8,
    justifyContent: 'center',
  },
  verifyButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
});
