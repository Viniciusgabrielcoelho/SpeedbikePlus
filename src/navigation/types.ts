import type { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Dashboard: undefined;
  Cockpit: undefined;
  Maps: undefined;
  Garage: undefined;
  Config: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  SignUp: undefined;
  Walkthrough: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  DevicesModal: undefined;
  PasswordModal: undefined;
  SliderModal: undefined;
  History: undefined;
  Maintenance: undefined;
  Settings: undefined;
  RideTools: undefined;
  About: undefined;
  Terms: undefined;
  Support: undefined;
};
