import React from 'react';
import {
  Modal, View, Text, StyleSheet, ScrollView, TouchableOpacity, SafeAreaView,
} from 'react-native';
import { formatRxDateTime, getPrescriptionPurposeLabel } from '../utils/prescriptionGrouping';

interface Props {
  visible: boolean;
  group: any | null;
  onClose: () => void;
  onViewOrder: (prescriptionId: number) => void;
}

function OrderCard({ rx, onViewOrder }: { rx: any; onViewOrder: (id: number) => void }) {
  const purpose = getPrescriptionPurposeLabel(rx);
  const items = Array.isArray(rx.items) ? rx.items : [];
  const isDischarge = rx.type === 'discharge';

  return (
    <View style={styles.orderCard}>
      <View style={styles.orderTop}>
        <View style={{ flex: 1 }}>
          <View style={styles.badgeRow}>
            <Text style={styles.rxId}>Rx #{rx.id}</Text>
            <View style={[styles.pill, isDischarge ? styles.pillGreen : styles.pillBlue]}>
              <Text style={[styles.pillText, isDischarge ? { color: '#047857' } : { color: '#1d4ed8' }]}>
                {purpose}
              </Text>
            </View>
            <View style={[styles.pill, rx.status === 'active' ? styles.pillEmerald : styles.pillGray]}>
              <Text style={[styles.pillText, rx.status === 'active' ? { color: '#047857' } : { color: '#475569' }]}>
                {rx.status}
              </Text>
            </View>
            {rx.dispensed && (
              <View style={[styles.pill, styles.pillEmerald]}>
                <Text style={[styles.pillText, { color: '#047857' }]}>Dispensed</Text>
              </View>
            )}
          </View>
          <Text style={styles.orderMeta}>
            {formatRxDateTime(rx)}
            {rx.doctor ? ` • Dr. ${rx.doctor.first_name} ${rx.doctor.last_name}` : ''}
            {rx.consultation_id ? ` • Consult #${rx.consultation_id}` : ''}
          </Text>
        </View>
        <TouchableOpacity style={styles.viewBtn} onPress={() => onViewOrder(rx.id)}>
          <Text style={styles.viewBtnText}>View Details</Text>
        </TouchableOpacity>
      </View>

      {items.length > 0 ? (
        <View style={styles.itemsWrap}>
          {items.map((it: any, idx: number) => (
            <View key={it.id || idx} style={styles.medChip}>
              <Text style={styles.medName}>{it.medication_name}</Text>
              <Text style={styles.medMeta}>
                {it.dosage} • {it.frequency}x {it.frequency_unit} • {it.duration} ({it.route})
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyMed}>No medication items encoded.</Text>
      )}
    </View>
  );
}

export default function PatientPrescriptionModal({ visible, group, onClose, onViewOrder }: Props) {
  if (!group) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>{group.patientName}</Text>
          <Text style={styles.headerSub}>
            Patient #{group.patientId} • {group.totalOrders} order(s) • {group.totalItems} item(s)
          </Text>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          {group.confinementGroups.map((conf: any) => (
            <View key={conf.key} style={styles.confBox}>
              <View style={styles.confHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.confTitle}>
                    {conf.label}{conf.roomStr ? ` • ${conf.roomStr}` : ''}
                  </Text>
                  {conf.admissionDate && (
                    <Text style={styles.confDates}>
                      Admitted: {new Date(conf.admissionDate).toLocaleDateString()}
                      {conf.dischargeDate ? ` • Discharged: ${new Date(conf.dischargeDate).toLocaleDateString()}` : ''}
                    </Text>
                  )}
                </View>
                {conf.status && (
                  <View style={[styles.pill, styles.pillGray]}>
                    <Text style={[styles.pillText, { color: '#334155' }]}>{conf.status}</Text>
                  </View>
                )}
              </View>

              {conf.inHospitalOrders.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.secLabel, { color: '#0284c7' }]}>
                    IN-HOSPITAL ORDERS ({conf.inHospitalOrders.length})
                  </Text>
                  {conf.inHospitalOrders.map((rx: any) => (
                    <OrderCard key={rx.id} rx={rx} onViewOrder={onViewOrder} />
                  ))}
                </View>
              )}

              {conf.dischargeOrders.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.secLabel, { color: '#059669' }]}>
                    DISCHARGE / HOME MEDICATIONS ({conf.dischargeOrders.length})
                  </Text>
                  {conf.dischargeOrders.map((rx: any) => (
                    <OrderCard key={rx.id} rx={rx} onViewOrder={onViewOrder} />
                  ))}
                </View>
              )}

              {conf.otherOrders.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.secLabel, { color: '#64748b' }]}>
                    OUTPATIENT ORDERS ({conf.otherOrders.length})
                  </Text>
                  {conf.otherOrders.map((rx: any) => (
                    <OrderCard key={rx.id} rx={rx} onViewOrder={onViewOrder} />
                  ))}
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  header: { backgroundColor: '#1e293b', padding: 16 },
  backBtn: { marginBottom: 6 },
  backText: { color: '#38bdf8', fontWeight: '700', fontSize: 14 },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  headerSub: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 14, paddingBottom: 32 },
  confBox: { backgroundColor: '#fff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', gap: 12 },
  confHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 10 },
  confTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  confDates: { fontSize: 11, color: '#64748b', marginTop: 2 },
  section: { gap: 8 },
  secLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  orderCard: { backgroundColor: '#f8fafc', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  rxId: { fontWeight: '800', color: '#0f172a', fontSize: 14 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  pillBlue: { backgroundColor: '#dbeafe' },
  pillGreen: { backgroundColor: '#d1fae5' },
  pillEmerald: { backgroundColor: '#d1fae5' },
  pillGray: { backgroundColor: '#e2e8f0' },
  pillText: { fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  orderMeta: { fontSize: 11, color: '#64748b', marginTop: 4 },
  viewBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  viewBtnText: { fontSize: 11, fontWeight: '700', color: '#0f172a' },
  itemsWrap: { gap: 6 },
  medChip: { backgroundColor: '#fff', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  medName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  medMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  emptyMed: { fontSize: 12, color: '#94a3b8', fontStyle: 'italic' },
});
