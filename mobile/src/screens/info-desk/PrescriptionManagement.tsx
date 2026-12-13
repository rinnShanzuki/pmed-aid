import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useOrientation } from '../../hooks/useOrientation';
import api from '../../services/api';
import PatientPrescriptionModal from '../../components/PatientPrescriptionModal';
import { formatRxDateTime, groupPrescriptionsByPatient } from '../../utils/prescriptionGrouping';

type TabType = 'all' | 'inpatient' | 'discharge';
type SortOption = 'recent-old' | 'old-recent' | 'a-z' | 'z-a';

export default function PrescriptionManagement() {
  const { user } = useAuth();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { width, height, isLandscape } = useOrientation();
  
  const [loading, setLoading] = useState(true);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [sortOption, setSortOption] = useState<SortOption>('recent-old');
  const [handoverCount, setHandoverCount] = useState(0);
  const [selectedPatientGroup, setSelectedPatientGroup] = useState<any | null>(null);

  useEffect(() => {
    fetchPrescriptions();
  }, []);

  useEffect(() => {
    if (route.params?.patientName) {
      setSearchQuery(route.params.patientName);
    }
    if (route.params?.tab) {
      setActiveTab(route.params.tab);
    }
  }, [route.params]);

  const fetchPrescriptions = async () => {
    try {
      setLoading(true);
      const response = await api.get('/prescriptions');
      const data = response.data.data || [];
      setPrescriptions(data);

      const handoverRx = data.filter((p: any) => p.status === 'pending_encoding');
      setHandoverCount(handoverRx.length);
    } catch (err: any) {
      console.error('Prescriptions fetch error:', err);
      setPrescriptions([]);
      setHandoverCount(0);
    } finally {
      setLoading(false);
    }
  };

  // Visibility check matching web app (In-Hospital & Discharge admissions only)
  const isVisible = (rx: any) => {
    if (rx.type === 'outpatient') return false;
    return rx.admission_id != null;
  };

  // Unique patient counts for each tab
  const baseEncoded = useMemo(() => {
    return prescriptions.filter((rx: any) => rx.status !== 'pending_encoding' && isVisible(rx));
  }, [prescriptions]);

  const allCount = useMemo(() => groupPrescriptionsByPatient(baseEncoded).length, [baseEncoded]);
  const inpatientCount = useMemo(
    () => groupPrescriptionsByPatient(baseEncoded.filter((rx: any) => rx.type === 'in_hospital')).length,
    [baseEncoded]
  );
  const dischargeCount = useMemo(
    () => groupPrescriptionsByPatient(baseEncoded.filter((rx: any) => rx.type === 'discharge')).length,
    [baseEncoded]
  );

  // Filtered and grouped by patient
  const groupedPatients = useMemo(() => {
    const filtered = baseEncoded.filter((rx: any) => {
      if (activeTab === 'inpatient' && rx.type !== 'in_hospital') return false;
      if (activeTab === 'discharge' && rx.type !== 'discharge') return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const patientName = `${rx.patient?.first_name || ''} ${rx.patient?.last_name || ''}`.toLowerCase();
        const meds = (rx.items || []).map((it: any) => it.medication_name || '').join(' ').toLowerCase();
        return patientName.includes(query) || meds.includes(query);
      }
      return true;
    });

    const groups = groupPrescriptionsByPatient(filtered);
    return [...groups].sort((a: any, b: any) => {
      const dateA = a.latestTimestamp || 0;
      const dateB = b.latestTimestamp || 0;
      const nameA = (a.patientName || '').toLowerCase();
      const nameB = (b.patientName || '').toLowerCase();

      switch (sortOption) {
        case 'old-recent':
          return dateA - dateB;
        case 'a-z':
          return nameA.localeCompare(nameB);
        case 'z-a':
          return nameB.localeCompare(nameA);
        case 'recent-old':
        default:
          return dateB - dateA;
      }
    });
  }, [baseEncoded, activeTab, searchQuery, sortOption]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  // Calculate responsive column widths
  const availableWidth = isLandscape ? width - 40 : width - 24;
  const numberOfColumns = 6;
  const minColWidth = 85;
  const equalWidth = availableWidth / numberOfColumns;
  const colWidth = Math.max(minColWidth, Math.floor(equalWidth));
  const totalTableWidth = colWidth * numberOfColumns;
  const needsHorizontalScroll = totalTableWidth > availableWidth;

  return (
    <View style={styles.container}>
      <ScrollView 
        contentContainerStyle={[
          styles.scrollContent,
          isLandscape && styles.scrollContentLandscape
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Search and Handover Button */}
        <View style={styles.searchRow}>
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="🔍 Search patient or doctor…"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholderTextColor="#94a3b8"
            />
          </View>
          <TouchableOpacity style={styles.handoverButton}>
            <Text style={styles.handoverButtonText}>Handovers ({handoverCount})</Text>
          </TouchableOpacity>
        </View>

        {/* Filter Section: Tabs & Sort Pills */}
        <View style={styles.filterSection}>
          {/* Tabs */}
          <View style={styles.tabsContainer}>
            <TouchableOpacity 
              style={[styles.tab, activeTab === 'all' && styles.tabActive]}
              onPress={() => setActiveTab('all')}
            >
              <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
                All ({allCount})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.tab, activeTab === 'inpatient' && styles.tabActive]}
              onPress={() => setActiveTab('inpatient')}
            >
              <Text style={[styles.tabText, activeTab === 'inpatient' && styles.tabTextActive]}>
                In-Hospital ({inpatientCount})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.tab, activeTab === 'discharge' && styles.tabActive]}
              onPress={() => setActiveTab('discharge')}
            >
              <Text style={[styles.tabText, activeTab === 'discharge' && styles.tabTextActive]}>
                Discharge ({dischargeCount})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Sort Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sortScroll}>
            <View style={styles.sortContainer}>
              <Text style={styles.sortLabel}>Sort by:</Text>
              {[
                { id: 'recent-old' as SortOption, label: 'Newest' },
                { id: 'old-recent' as SortOption, label: 'Oldest' },
                { id: 'a-z' as SortOption, label: 'Patient (A-Z)' },
                { id: 'z-a' as SortOption, label: 'Patient (Z-A)' },
              ].map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.sortPill, sortOption === item.id && styles.sortPillActive]}
                  onPress={() => setSortOption(item.id)}
                >
                  <Text style={[styles.sortPillText, sortOption === item.id && styles.sortPillTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>

        {/* Main Card */}
        <View style={styles.mainCard}>
          {/* Table - Responsive scrolling only if needed */}
          <ScrollView 
            horizontal={needsHorizontalScroll} 
            showsHorizontalScrollIndicator={needsHorizontalScroll}
            style={styles.horizontalScroll}
            contentContainerStyle={{
              width: needsHorizontalScroll ? totalTableWidth : '100%'
            }}
          >
            <View style={[
              styles.tableWrapper,
              isLandscape && styles.tableWrapperLandscape
            ]}>
              {/* Table Header */}
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { width: colWidth }]}>PATIENT</Text>
                <Text style={[styles.th, { width: colWidth }]}>ORDERS</Text>
                <Text style={[styles.th, { width: colWidth }]}>MEDICATIONS</Text>
                <Text style={[styles.th, { width: colWidth }]}>STATUS</Text>
                <Text style={[styles.th, { width: colWidth }]}>LAST PRESCRIBED</Text>
                <Text style={[styles.th, { width: colWidth }]}>ACTIONS</Text>
              </View>

              {/* Grouped Patient Rows (1 row per patient) */}
              {groupedPatients.length === 0 ? (
                <Text style={styles.emptyState}>No prescriptions found</Text>
              ) : (
                groupedPatients.map((grp: any) => (
                    <View key={`pat-${grp.patientId}`} style={styles.tableRow}>
                      <Text 
                        style={[styles.td, styles.tdBold, { width: colWidth }]} 
                        numberOfLines={2}
                      >
                        {grp.patientName}
                      </Text>
                      <Text 
                        style={[styles.td, { width: colWidth }]} 
                        numberOfLines={2}
                      >
                        {grp.inHospitalCount} In-Hosp • {grp.dischargeCount} Disch
                      </Text>
                      <Text style={[styles.td, { width: colWidth }]} numberOfLines={2}>
                        {grp.medPreview}
                      </Text>
                      <View style={[styles.td, { width: colWidth, justifyContent: 'center' }]}>
                        <View style={[
                          styles.statusBadge,
                          grp.activeCount > 0 ? styles.statusActive : styles.statusCompleted,
                        ]}>
                          <Text style={[
                            styles.statusText,
                            grp.activeCount > 0 ? styles.statusActiveText : styles.statusCompletedText,
                          ]} numberOfLines={1}>
                            {grp.activeCount > 0 ? `${grp.activeCount} Active` : 'Completed'}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.td, styles.tdDate, { width: colWidth }]} numberOfLines={2}>
                        {formatRxDateTime(grp.latestOrder)}
                      </Text>
                      <View style={[styles.td, { width: colWidth, justifyContent: 'center' }]}>
                        <TouchableOpacity 
                          style={styles.viewButton}
                          onPress={() => setSelectedPatientGroup(grp)}
                        >
                          <Text style={styles.viewButtonText}>View ({grp.totalOrders})</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
              )}
            </View>
          </ScrollView>
        </View>
      </ScrollView>
      <PatientPrescriptionModal
        visible={!!selectedPatientGroup}
        group={selectedPatientGroup}
        onClose={() => setSelectedPatientGroup(null)}
        onViewOrder={(id) => {
          setSelectedPatientGroup(null);
          navigation.navigate('PrescriptionDetail', { prescriptionId: id });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    padding: 12,
    paddingBottom: 40,
  },
  scrollContentLandscape: {
    padding: 16,
    paddingBottom: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  searchContainer: {
    flex: 1,
  },
  searchInput: {
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0f172a',
  },
  handoverButton: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  handoverButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  mainCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    alignItems: 'center',
  },
  tabActive: {
    borderBottomColor: '#3b82f6',
  },
  tabText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
  },
  tabTextActive: {
    color: '#3b82f6',
    fontWeight: '700',
  },
  horizontalScroll: {
    marginHorizontal: -12,
    paddingHorizontal: 12,
  },
  tableWrapper: {
    backgroundColor: '#f8fafc',
    borderRadius: 6,
    minWidth: '100%',
  },
  tableWrapperLandscape: {
    width: '100%',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  th: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    paddingHorizontal: 6,
    textAlign: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  td: {
    fontSize: 12,
    color: '#0f172a',
    paddingHorizontal: 6,
    textAlign: 'center',
  },
  filterSection: {
    marginBottom: 12,
  },
  sortScroll: {
    marginTop: 8,
    marginBottom: 4,
  },
  sortContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sortLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginRight: 4,
  },
  sortPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sortPillActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#3b82f6',
  },
  sortPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  sortPillTextActive: {
    color: '#2563eb',
  },
  tdBold: {
    fontWeight: '600',
  },
  tdDate: {
    fontSize: 11,
    color: '#64748b',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
  },
  statusActive: {
    backgroundColor: '#dcfce7',
  },
  statusCompleted: {
    backgroundColor: '#eff6ff',
  },
  statusPending: {
    backgroundColor: '#fef3c7',
  },
  statusText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#0f172a',
  },
  statusActiveText: {
    color: '#16a34a',
  },
  statusCompletedText: {
    color: '#2563eb',
  },
  statusPendingText: {
    color: '#d97706',
  },
  viewButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#eff6ff',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  viewButtonText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#2563eb',
  },
  emptyState: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    paddingVertical: 20,
  },
});
