import { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useModuleConfigSync } from './src/features/config/useModuleConfigSync';
import { useSafetyAlerts } from './src/features/dashboard/useSafetyAlerts';
import { useTwoStepCutLog } from './src/features/dashboard/useTwoStepCutLog';
import { RootNavigator } from './src/navigation/RootNavigator';
import { useSettingsStore } from './src/store/useSettingsStore';

function App() {
  // Sincroniza os ajustes do app com o módulo, em qualquer tela.
  useModuleConfigSync();
  // Registra cortes do Two Step no Histórico, sem mexer no módulo.
  useTwoStepCutLog();
  // Alertas de temperatura/tensão com histerese, sem interromper a tela.
  useSafetyAlerts();
  useEffect(() => {
    void useSettingsStore.getState().loadModulePassword();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <RootNavigator />
    </SafeAreaProvider>
  );
}

export default App;
