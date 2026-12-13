import React from 'react';
import { createDrawerNavigator, DrawerContentScrollView, DrawerItemList } from '@react-navigation/drawer';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { useOrientation } from '../hooks/useOrientation';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Nurse & Shared Screens
import NurseDashboard from '../screens/nurse/NurseDashboard';
import QrScanner from '../screens/nurse/QrScanner';
import AssignedPatients from '../screens/nurse/AssignedPatients';
import PatientActivityLogsScreen from '../screens/nurse/PatientActivityLogsScreen';
import MedAdministration from '../screens/nurse/MedAdministration';
import MedMonitoring from '../screens/nurse/MedMonitoring';
import AlertCenter from '../screens/nurse/AlertCenter';
import NurseScheduleScreen from '../screens/common/NurseScheduleScreen';
import ShiftEndorsementScreen from '../screens/common/ShiftEndorsementScreen';
import { canUseMedicationScanner, getNursePositionLabel } from '../utils/nurseRole';

const Drawer = createDrawerNavigator();

function CustomDrawerContent(props: any) {
  const { logout } = useAuth();

  return (
    <DrawerContentScrollView 
      {...props} 
      style={styles.drawerContainer} 
      contentContainerStyle={styles.contentContainer}
      scrollEnabled={true}
    >
      {/* Brand Header */}
      <View style={styles.brandSection}>
        <Text style={styles.brandIcon}>+</Text>
        <View>
          <Text style={styles.brandName}>PMed-Aid</Text>
          {props.roleLabel ? (
            <Text style={{ fontSize: 11, color: '#94a3b8', fontWeight: '600' }}>{props.roleLabel}</Text>
          ) : null}
        </View>
      </View>

      {/* Drawer Menu Items - Scrollable */}
      <ScrollView style={styles.menuSection} scrollEnabled={true}>
        <DrawerItemList {...props} />
      </ScrollView>

      {/* Sign Out Button */}
      <View style={styles.logoutSection}>
        <TouchableOpacity 
          style={styles.logoutButton} 
          onPress={logout}
        >
          <MaterialCommunityIcons name="logout" size={20} color="#ef4444" />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </DrawerContentScrollView>
  );
}

export default function NurseDrawerNavigator() {
  const { user } = useAuth();
  const { width, isLandscape } = useOrientation();
  const showScanner = canUseMedicationScanner(user);
  const roleLabel = getNursePositionLabel(user);

  // Responsive drawer width
  const drawerWidth = isLandscape ? Math.min(280, width * 0.35) : 260;

  return (
    <Drawer.Navigator
      drawerContent={(props) => (
        <CustomDrawerContent {...props} roleLabel={roleLabel} />
      )}
      screenOptions={{
        headerStyle: {
          backgroundColor: '#2c3e50',
        },
        headerTintColor: '#fff',
        headerTitleStyle: {
          fontWeight: '700',
        },
        drawerStyle: {
          backgroundColor: '#2c3e50',
          width: drawerWidth,
        },
        drawerActiveTintColor: '#fff',
        drawerInactiveTintColor: '#94a3b8',
        drawerActiveBackgroundColor: '#3b82f6',
        drawerLabelStyle: {
          fontSize: 15,
          fontWeight: '600',
        },
        drawerItemStyle: {
          borderRadius: 8,
          marginVertical: 2,
        },
      }}
    >
      <Drawer.Screen
        name="Dashboard"
        component={NurseDashboard}
        options={{
          title: 'Nurse Dashboard',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="view-dashboard" size={20} color={color} />,
        }}
      />
      <Drawer.Screen
        name="NurseSchedule"
        component={NurseScheduleScreen}
        options={{
          title: 'My Duty Schedule',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="calendar-clock" size={20} color={color} />,
        }}
      />
      <Drawer.Screen
        name="PatientMonitoring"
        component={AssignedPatients}
        options={{
          title: 'Ward Patients & Activities',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="heart-pulse" size={20} color={color} />,
        }}
      />
      <Drawer.Screen
        name="MedAdministration"
        component={MedAdministration}
        options={{
          title: 'Med Administration (MAR)',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="pill" size={20} color={color} />,
        }}
      />
      {showScanner && (
        <Drawer.Screen
          name="QrScanner"
          component={QrScanner}
          options={{
            title: 'Scan QR Code',
            drawerIcon: ({ color }) => <MaterialCommunityIcons name="qrcode-scan" size={20} color={color} />,
          }}
        />
      )}
      <Drawer.Screen
        name="MedicationSchedule"
        component={MedMonitoring}
        options={{
          title: 'Medication Monitoring',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="chart-bar" size={20} color={color} />,
        }}
      />
      <Drawer.Screen
        name="ShiftEndorsement"
        component={ShiftEndorsementScreen}
        options={{
          title: 'Shift Endorsement & Census',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="clipboard-check" size={20} color={color} />,
        }}
      />
      <Drawer.Screen
        name="AlertCenter"
        component={AlertCenter}
        options={{
          title: 'Alert Center',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="bell-alert" size={20} color={color} />,
        }}
      />
      <Drawer.Screen
        name="PatientActivityLogs"
        component={PatientActivityLogsScreen}
        options={{
          title: 'Patient Activity Logs',
          drawerItemStyle: { display: 'none' },
        }}
      />
    </Drawer.Navigator>
  );
}

const styles = StyleSheet.create({
  drawerContainer: {
    backgroundColor: '#2c3e50',
    flex: 1,
  },
  contentContainer: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  brandSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#34495e',
    marginBottom: 10,
  },
  brandIcon: {
    fontSize: 28,
    fontWeight: '700',
    color: '#3b82f6',
    marginRight: 8,
  },
  brandName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#fff',
  },
  menuSection: {
    flex: 1,
    paddingHorizontal: 12,
  },
  logoutSection: {
    borderTopWidth: 1,
    borderTopColor: '#34495e',
    padding: 16,
    marginTop: 12,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
    gap: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ef4444',
  },
});
