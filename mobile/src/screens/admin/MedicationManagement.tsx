import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import api from '../../services/api';

interface InventoryMed {
  id: number;
  name: string;
  generic_name?: string;
  category?: string;
  dosage?: string;
  form?: string;
  stock_quantity: number;
  reorder_level?: number;
  unit_price?: number;
  status?: string;
  expiry_date?: string;
}

interface PendingPickup {
  id: number;
  prescription_number?: string;
  prescription_type?: string;
  created_at?: string;
  patient?: { first_name?: string; last_name?: string };
  doctor?: { first_name?: string; last_name?: string };
  items?: Array<{
    id: number;
    medication_name?: string;
    dosage?: string;
    quantity?: number;
    medication?: { name?: string };
  }>;
}

const MED_TABS = [
  { value: 'all', label: 'All Stock' },
  { value: 'available', label: 'Available' },
  { value: 'low stock', label: 'Low Stock' },
  { value: 'out of stock', label: 'Out of Stock' },
  { value: 'pending_pickups', label: 'Pending Pickups' },
];

export default function MedicationManagement({ route }: any) {
  const [medications, setMedications] = useState<InventoryMed[]>([]);
  const [pendingPickups, setPendingPickups] = useState<PendingPickup[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const targetTab = route?.params?.initialTab || route?.params?.status || 'all';
  const [activeTab, setActiveTab] = useState<string>(targetTab);

  useEffect(() => {
    const newTab = route?.params?.initialTab || route?.params?.status;
    if (newTab) {
      setActiveTab(newTab);
    }
  }, [route?.params?.initialTab, route?.params?.status, route?.params?.timestamp]);

  const fetchPharmacyData = useCallback(async () => {
    try {
      const [invRes, pickupRes] = await Promise.all([
        api.get('/pharmacy/inventory'),
        api.get('/pharmacy/pending-pickups'),
      ]);
      const invData = invRes.data?.data || invRes.data || {};
      const meds = Array.isArray(invData.medications)
        ? invData.medications
        : Array.isArray(invData)
          ? invData
          : [];
      setMedications(meds);
      setSummary(invData.summary || {});

      const pickups = pickupRes.data?.data || pickupRes.data || [];
      setPendingPickups(Array.isArray(pickups) ? pickups : []);
    } catch (error) {
      console.error('Error fetching pharmacy inventory:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPharmacyData();
  }, [fetchPharmacyData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchPharmacyData();
  };

  const getMedStatus = (med: InventoryMed) => {
    if (med.status) return med.status;
    const qty = Number(med.stock_quantity || 0);
    const reorder = Number(med.reorder_level || 10);
    if (qty <= 0) return 'Out of Stock';
    if (qty <= reorder) return 'Low Stock';
    return 'Available';
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'available':
      case 'in stock':
        return '#dcfce7';
      case 'low stock':
        return '#fef3c7';
      case 'out of stock':
        return '#fee2e2';
      default:
        return '#f1f5f9';
    }
  };

  const getStatusTextColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'available':
      case 'in stock':
        return '#16a34a';
      case 'low stock':
        return '#d97706';
      case 'out of stock':
        return '#dc2626';
      default:
        return '#475569';
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredMedications = medications.filter((med) => {
    const status = getMedStatus(med).toLowerCase();
    const matchesTab = activeTab === 'all' || status === activeTab.toLowerCase();
    const matchesSearch =
      !q ||
      med.name?.toLowerCase().includes(q) ||
      med.generic_name?.toLowerCase().includes(q) ||
      med.category?.toLowerCase().includes(q);
    return matchesTab && matchesSearch;
  });

  const filteredPickups = pendingPickups.filter((rx) => {
    if (!q) return true;
    const patientName = `${rx.patient?.first_name || ''} ${rx.patient?.last_name || ''}`.toLowerCase();
    const doctorName = `${rx.doctor?.first_name || ''} ${rx.doctor?.last_name || ''}`.toLowerCase();
    return (
      patientName.includes(q) ||
      doctorName.includes(q) ||
      String(rx.prescription_number || rx.id).toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>Loading pharmacy inventory...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.headerIcon}>💊</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Pharmacy Inventory (Read-Only)</Text>
            <Text style={styles.headerSubtitle}>
              Total: {summary.total_medications ?? medications.length} • Low: {summary.low_stock ?? 0} • Out: {summary.out_of_stock ?? 0} • Pending Pickups: {pendingPickups.length}
            </Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {MED_TABS.map((tab) => (
            <TouchableOpacity
              key={tab.value}
              onPress={() => setActiveTab(tab.value)}
              style={[styles.tab, activeTab === tab.value && styles.tabActive]}
            >
              <Text style={[styles.tabText, activeTab === tab.value && styles.tabTextActive]}>
                {tab.label}
                {tab.value === 'pending_pickups' ? ` (${pendingPickups.length})` : ''}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.searchContainer}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder={
              activeTab === 'pending_pickups'
                ? 'Search pending pickups by patient or Rx #...'
                : 'Search medications by name, generic, or category...'
            }
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholderTextColor="#94a3b8"
          />
        </View>
      </View>

      {activeTab === 'pending_pickups' ? (
        <ScrollView
          style={styles.listBody}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {filteredPickups.length === 0 ? (
            <View style={styles.emptyRow}>
              <Text style={styles.emptyText}>No pending pharmacy pickups</Text>
            </View>
          ) : (
            filteredPickups.map((rx) => (
              <View key={rx.id} style={styles.pickupCard}>
                <View style={styles.pickupHeader}>
                  <Text style={styles.pickupTitle}>
                    {rx.patient ? `${rx.patient.first_name || ''} ${rx.patient.last_name || ''}`.trim() : 'Patient'}
                  </Text>
                  <View style={styles.pickupBadge}>
                    <Text style={styles.pickupBadgeText}>
                      {rx.prescription_type === 'discharge' ? 'Discharge' : 'In-Hospital'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.pickupMeta}>
                  Rx #{rx.prescription_number || rx.id} • Dr. {rx.doctor?.first_name || ''} {rx.doctor?.last_name || ''}
                </Text>
                {(rx.items || []).map((item) => (
                  <Text key={item.id} style={styles.pickupItem}>
                    • {item.medication_name || item.medication?.name || 'Medication'} {item.dosage ? `(${item.dosage})` : ''} — Qty {item.quantity ?? 1}
                  </Text>
                ))}
              </View>
            ))
          )}
        </ScrollView>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={true}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <View style={styles.tableContainer}>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableHeaderText, styles.colName]}>MEDICATION</Text>
              <Text style={[styles.tableHeaderText, styles.colGeneric]}>GENERIC NAME</Text>
              <Text style={[styles.tableHeaderText, styles.colCategory]}>CATEGORY</Text>
              <Text style={[styles.tableHeaderText, styles.colStock]}>STOCK</Text>
              <Text style={[styles.tableHeaderText, styles.colStatus]}>STATUS</Text>
            </View>

            <ScrollView style={styles.tableBody} showsVerticalScrollIndicator={false}>
              {filteredMedications.length > 0 ? (
                filteredMedications.map((med) => {
                  const statusLabel = getMedStatus(med);
                  return (
                    <View key={med.id} style={styles.tableRow}>
                      <View style={[styles.tableCell, styles.colName]}>
                        <Text style={styles.medName}>{med.name}</Text>
                        {med.dosage ? <Text style={styles.medSub}>{med.dosage} {med.form || ''}</Text> : null}
                      </View>
                      <View style={[styles.tableCell, styles.colGeneric]}>
                        <Text style={styles.genericText}>{med.generic_name || 'N/A'}</Text>
                      </View>
                      <View style={[styles.tableCell, styles.colCategory]}>
                        <Text style={styles.categoryText}>{med.category || 'N/A'}</Text>
                      </View>
                      <View style={[styles.tableCell, styles.colStock]}>
                        <Text style={styles.stockText}>{med.stock_quantity ?? 0}</Text>
                      </View>
                      <View style={[styles.tableCell, styles.colStatus]}>
                        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(statusLabel) }]}>
                          <Text style={[styles.statusText, { color: getStatusTextColor(statusLabel) }]}>
                            {statusLabel}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })
              ) : (
                <View style={styles.emptyRow}>
                  <Text style={styles.emptyText}>No medications found</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  loadingText: { marginTop: 10, color: '#64748b', fontSize: 13 },
  header: {
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 12,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { fontSize: 24, marginRight: 10 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1e293b' },
  headerSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  tabsRow: { gap: 8, paddingVertical: 4 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  tabActive: { backgroundColor: '#2563eb' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  tabTextActive: { color: '#fff' },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 40,
  },
  searchIcon: { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: '#1e293b' },
  listBody: { flex: 1, padding: 16 },
  pickupCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pickupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pickupTitle: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  pickupBadge: { backgroundColor: '#dbeafe', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  pickupBadgeText: { fontSize: 11, fontWeight: '700', color: '#1d4ed8' },
  pickupMeta: { fontSize: 12, color: '#64748b', marginTop: 4, marginBottom: 8 },
  pickupItem: { fontSize: 13, color: '#334155', marginTop: 3 },
  tableContainer: { minWidth: 680, flex: 1 },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableHeaderText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  tableBody: { flex: 1, backgroundColor: '#fff' },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    alignItems: 'center',
  },
  tableCell: { justifyContent: 'center', paddingRight: 8 },
  colName: { width: 190 },
  colGeneric: { width: 160 },
  colCategory: { width: 130 },
  colStock: { width: 80 },
  colStatus: { width: 120 },
  medName: { fontSize: 14, fontWeight: '600', color: '#1e293b' },
  medSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  genericText: { fontSize: 13, color: '#475569' },
  categoryText: { fontSize: 13, color: '#475569' },
  stockText: { fontSize: 14, fontWeight: '700', color: '#1e293b' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, alignSelf: 'flex-start' },
  statusText: { fontSize: 11, fontWeight: '700' },
  emptyRow: { padding: 40, alignItems: 'center' },
  emptyText: { fontSize: 14, color: '#94a3b8' },
});
