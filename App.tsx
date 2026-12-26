import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useModuleConfigSync } from './src/features/config/useModuleConfigSync';
import { RootNavigator } from './src/navigation/RootNavigator';

function App() {
  // Sincroniza os ajustes do app com o módulo, em qualquer tela.
  useModuleConfigSync();

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <RootNavigator />
    </SafeAreaProvider>
  );
}

export default App;
