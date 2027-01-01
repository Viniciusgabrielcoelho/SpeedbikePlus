import {
  DarkTheme as NavigationDarkTheme,
  NavigationContainer,
  useRoute,
  type Theme,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors, radius } from '../theme';
import { useAuthStore } from '../store/useAuthStore';
import {
  AboutScreen,
  CockpitScreen,
  ConfigScreen,
  DashboardScreen,
  DevicesModal,
  GarageScreen,
  HistoryScreen,
  LoginScreen,
  MaintenanceScreen,
  MapsScreen,
  PasswordModal,
  ProfileScreen,
  RideToolsScreen,
  SettingsScreen,
  SignUpScreen,
  SliderModal,
  SupportScreen,
  TermsScreen,
  WalkthroughScreen,
} from '../screens';
import type { MainTabParamList, RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const speedbikeTheme: Theme = {
  ...NavigationDarkTheme,
  colors: {
    ...NavigationDarkTheme.colors,
    primary: colors.primary,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};

const TAB_ICONS: Record<keyof MainTabParamList, string> = {
  Dashboard: 'speedometer-outline',
  Cockpit: 'car-sport-outline',
  Maps: 'map-outline',
  Garage: 'bicycle-outline',
  Config: 'options-outline',
  Profile: 'person-circle-outline',
};

function TabIcon({
  name,
  color,
  focused,
}: {
  name: string;
  color: string;
  focused: boolean;
}) {
  return (
    <View style={[tabStyles.pill, focused && tabStyles.pillActive]}>
      <Ionicons name={name} size={20} color={color} />
    </View>
  );
}

const tabStyles = StyleSheet.create({
  pill: {
    width: 46,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: colors.primaryMuted,
  },
});

function RouteTabIcon({
  color,
  focused,
}: {
  color: string;
  focused: boolean;
}) {
  const route = useRoute();
  return (
    <TabIcon
      name={TAB_ICONS[route.name as keyof MainTabParamList]}
      color={color}
      focused={focused}
    />
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 66,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          letterSpacing: 0.6,
          textTransform: 'uppercase',
        },
        tabBarIcon: RouteTabIcon,
      }}>
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{ title: 'Painel' }}
      />
      <Tab.Screen
        name="Cockpit"
        component={CockpitScreen}
        options={{ title: 'Cockpit' }}
      />
      <Tab.Screen name="Maps" component={MapsScreen} options={{ title: 'Mapas' }} />
      <Tab.Screen
        name="Garage"
        component={GarageScreen}
        options={{ title: 'Garagem' }}
      />
      <Tab.Screen
        name="Config"
        component={ConfigScreen}
        options={{ title: 'Config' }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'Perfil' }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const user = useAuthStore(state => state.user);
  const hasSeenWalkthrough = useAuthStore(state => state.hasSeenWalkthrough);

  return (
    <NavigationContainer theme={speedbikeTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '600' },
          headerShadowVisible: false,
        }}>
        {!hasSeenWalkthrough ? (
          <Stack.Screen name="Walkthrough" component={WalkthroughScreen} />
        ) : !user ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="SignUp" component={SignUpScreen} />
          </>
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen
              name="History"
              component={HistoryScreen}
              options={{ headerShown: true, title: 'Histórico' }}
            />
            <Stack.Screen
              name="Maintenance"
              component={MaintenanceScreen}
              options={{ headerShown: true, title: 'Manutenção' }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsScreen}
              options={{ headerShown: true, title: 'Ajustes' }}
            />
            <Stack.Screen
              name="RideTools"
              component={RideToolsScreen}
              options={{ headerShown: true, title: 'Pilotagem' }}
            />
            <Stack.Screen
              name="About"
              component={AboutScreen}
              options={{ headerShown: true, title: 'Sobre' }}
            />
            <Stack.Screen
              name="Terms"
              component={TermsScreen}
              options={{ headerShown: true, title: 'Termos' }}
            />
            <Stack.Screen
              name="Support"
              component={SupportScreen}
              options={{ headerShown: true, title: 'Suporte' }}
            />
            <Stack.Group
              screenOptions={{
                presentation: 'modal',
                headerShown: true,
              }}>
              <Stack.Screen
                name="DevicesModal"
                component={DevicesModal}
                options={{ title: 'Dispositivos' }}
              />
              <Stack.Screen
                name="PasswordModal"
                component={PasswordModal}
                options={{ title: 'Segurança' }}
              />
              <Stack.Screen
                name="SliderModal"
                component={SliderModal}
                options={{ title: 'Ajuste fino' }}
              />
            </Stack.Group>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
