import React from 'react';
import { Alert, Linking, StyleSheet, Switch, Text, TouchableWithoutFeedback } from 'react-native';
import { Badge, Button, Card, Screen } from '../components';
import {
  AccountHeader,
  APP_VERSION_LABEL,
  SettingRow,
} from '../features/account';
import { useAlertsStore } from '../store/useAlertsStore';
import { useAuthStore, type AppPreferences } from '../store/useAuthStore';
import { useDeviceStore } from '../store/useDeviceStore';
import { useGarageStore } from '../store/useGarageStore';
import { useMaintenanceStore } from '../store/useMaintenanceStore';
import { useHistoryStore } from '../store/useHistoryStore';
import { useMapsStore } from '../store/useMapsStore';
import { useSecurityStore } from '../store/useSecurityStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSyncStatusStore } from '../store/useSyncStatusStore';
import { colors, typography } from '../theme';

export function SettingsScreen() {
  const preferences = useAuthStore(state => state.preferences);
  const setPreference = useAuthStore(state => state.setPreference);
  const resetAccountData = useAuthStore(state => state.resetAccountData);
  const logout = useAuthStore(state => state.logout);

  const resetMaps = useMapsStore(state => state.resetMaps);
  const resetSettings = useSettingsStore(state => state.resetSettings);
  const resetSecurity = useSecurityStore(state => state.resetSecurity);
  const resetDevice = useDeviceStore(state => state.reset);
  const clearHistory = useHistoryStore(state => state.clearHistory);

  const toggles: Array<{
    key: keyof AppPreferences;
    icon: string;
    title: string;
    description: string;
  }> = [
    {
      key: 'pushNotifications',
      icon: 'bell-outline',
      title: 'Notificações push',
      description: 'Avisos de conexão, manutenção e novidades.',
    },
    {
      key: 'maintenanceReminders',
      icon: 'wrench-outline',
      title: 'Lembretes de manutenção',
      description: 'Lembretes com base no histórico da moto.',
    },
    {
      key: 'soundAndHaptics',
      icon: 'vibrate',
      title: 'Sons e vibração',
      description: 'Retorno ao conectar, salvar e falhar.',
    },
  ];

  const renderSwitch = (key: keyof AppPreferences) => (
    <Switch
      value={preferences[key]}
      onValueChange={value => setPreference(key, value)}
      trackColor={{ false: colors.border, true: colors.primaryMuted }}
      thumbColor={preferences[key] ? colors.primary : colors.muted}
      ios_backgroundColor={colors.border}
    };
  };

  const openSystemSettings = () => {
    Alert.alert(
      'Abrir ajustes',
      'Abra os ajustes do aparelho para configurar permissões e redes.',
    ).catch(() => {
      Alert.alert(
        'Não foi possível abrir',
        'Abra os ajustes do aparelho manualmente.',
      );
    });
  };

  const explainPermission = (title: string, message: string) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Abrir ajustes', onPress: openSystemSettings },
      ],
    );
  };

  const confirmClearData = () => {
    Alert.alert(
      'Limpar dados do app',
      'Isso apaga mapas, histórico, garagem, manutenção, PIN, preferências, módulo conectado e sua conta local. Você voltará para a tela de login. Esta ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar tudo',
          style: 'destructive',
          onPress: () => {
            resetMaps();
            resetSettings();
            resetSecurity();
            resetDevice();
            clearHistory();
            useGarageStore.setState({ motorcycles: [] });
            useMaintenanceStore.setState({
              schedules: [],
              records: [],
              odometers: {},
            });
            useAlertsStore.getState().setActive(null);
            useSyncStatusStore.getState().reset();
            useAuthStore.setAccountData(null);
          },
        },
      ],
    );
  };

  const confirmLogout = () => {
    Alert.alert(
      'Sair da conta',
      'Você precisará entrar novamente com seu e-mail e senha.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sair', style: 'destructive', onPress: logout },
      ],
    );
  };

  return (
    <Screen>
      <AccountHeader
        title="Ajustes do app"
        subtitle="Preferências deste dispositivo, não do módulo."
      />

      <Card title="Preferências" subtitle="Ficam salvas neste aparelho.">
        {toggles.map((toggle, index) => (
          <SettingRow
            key={toggle.key}
            icon={toggle.icon}
            title={toggle.title}
            description={toggle.description}
            right={renderSwitch(toggle.key)}
            last={index === toggles.length - 1}
          />
        )}
      </Card>

      <Card title="Permissões" subtitle="Atalhos para os ajustes do sistema.">
        <SettingRow
          icon="bell-ring-outline"
          title="Notificações"
          description="Permitir avisos do Speedbike+"
          onPress={() =>
            explainPermission(
              'Permissão de notificações',
              'O Speedbike+ usa notificações para avisar sobre conexão, manutenção e novidades. O pedido oficial é feito pelo sistema na primeira notificação.',
            )
          }
        />
        <SettingRow
          icon="bluetooth"
          title="Bluetooth"
          description="Necessário para falar com o módulo da moto"
          onPress={() =>
            explainPermission(
              'Permissão de Bluetooth',
              'O Bluetooth é necessário para conectar ao módulo de injeção da sua moto. Autorize também a busca por dispositivos próximos.',
            )
          }
        />
      </Card>

      <Card title="Aparência e idioma">
        <SettingRow
          icon="translate"
          title="Idioma"
          description="Português (Brasil) · fixo nesta versão"
          right={<Text style={styles.value}>pt-BR</Text>}
        />
        <SettingRow
          icon="weather-night"
          title="Tema"
          description="Tema escuro · único nesta versão"
          right={<Text style={styles.value}>Escuro</Text>}
          last
        />
      </Card>

      <Card title="Dados do app" subtitle="Tudo fica armazenado neste aparelho.">
        <SettingRow
          icon="database-remove-outline"
          title="Limpar dados do app"
          description="Mapas, histórico, PIN, preferências e conta local"
          tone="danger"
          last
          onPress={confirmClearData}
        />
      </Card>

      <Button label="Sair da conta" variant="danger" onPress={confirmLogout} />

      <Text style={styles.version}>Speedbike+ · {APP_VERSION_LABEL}</Text>
    </Screen>
  );

  const styles = StyleSheet.create({
    value: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
    },
    version: {
      ...typography.caption,
      textAlign: 'center',
      marginTop: 32,
    },
  };