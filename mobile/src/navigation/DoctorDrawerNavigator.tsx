import React from 'react';
import { createDrawerNavigator, DrawerContentScrollView, DrawerItemList } from '@react-navigation/drawer';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { useOrientation } from '../hooks/useOrientation';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Doctor & Shared Screens
import DoctorDashboard from '../screens/doctor/DoctorDashboard';
import Consultations from '../screens/doctor/Consultations';
import MyPatients from '../screens/doctor/MyPatients';
import Prescriptions from '../screens/doctor/Prescriptions';
import DoctorScheduleScreen from '../screens/common/DoctorScheduleScreen';
import ShiftEndorsementScreen from '../screens/common/ShiftEndorsementScreen';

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
        <Text style={styles.brandName}>PMed-Aid</Text>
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

export default function DoctorDrawerNavigator() {
  const { width, height, isLandscape } = useOrientation();
  
  // Responsive drawer width
  const drawerWidth = isLandscape ? Math.min(280, width * 0.35) : 260;

  return (
    <Drawer.Navigator
      drawerContent={(props) => <CustomDrawerContent {...props} />}
      screenOptions={{
        headerStyle: {
          backgroundColor: '#1e3a5f',
        },
        headerTintColor: '#fff',
        headerTitleStyle: {
          fontWeight: '700',
        },
        drawerStyle: {
          backgroundColor: '#1e3a5f',
          width: drawerWidth,
        },
        drawerActiveTintColor: '#fff',
        drawerInactiveTintColor: '#94a3b8',
        drawerActiveBackgroundColor: '#10b981',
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
        component={DoctorDashboard}
        options={{
          title: 'Dashboard',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="view-dashboard" size={20} color={color} />,
        }}
      />
      <Drawer.Screen 
        name="Consultations" 
        component={Consultations}
        options={{
          title: 'Consultations',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="stethoscope" size={20} color={color} />,
        }}
      />
      <Drawer.Screen 
        name="MyPatients" 
        component={MyPatients}
        options={{
          title: 'My Patients',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="account-multiple" size={20} color={color} />,
        }}
      />
      <Drawer.Screen 
        name="Prescriptions" 
        component={Prescriptions}
        options={{
          title: 'Prescriptions',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="clipboard-list" size={20} color={color} />,
        }}
      />
      <Drawer.Screen
        name="DoctorSchedule"
        component={DoctorScheduleScreen}
        options={{
          title: 'My Duty Schedule',
          drawerIcon: ({ color }) => <MaterialCommunityIcons name="calendar-clock" size={20} color={color} />,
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
    </Drawer.Navigator>
  );
}

const styles = StyleSheet.create({
  drawerContainer: {
    backgroundColor: '#1e3a5f',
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
    borderBottomColor: '#2d4a6f',
    marginBottom: 10,
  },
  brandIcon: {
    fontSize: 28,
    fontWeight: '700',
    color: '#10b981',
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
    borderTopColor: '#2d4a6f',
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
