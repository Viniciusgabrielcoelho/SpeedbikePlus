import React, { useCallback, useState } from 'react';
import {
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EngineHealthCard } from '../features/engineHealth/EngineHealthCard';
import { GearEstimateCard } from '../features/gearEstimate/GearEstimateCard';
import { DragTimerPanel } from '../features/dragTimer/DragTimerPanel';
import { colors, radius, spacing, typography } from '../theme';

type Tool = 'health' | 'gear' | 'drag';

const TABS: ReadonlyArray<{ id: Tool; label: string }> = [
  { id: 'health', label: 'Saúde do motor' },
  { id: 'gear', label: 'Marcha estimada' },
  { id: 'drag', label: 'Arrancada' },
];

/** Tela única das 3 funções app-only, acessível com a moto parada. */
export function RideToolsScreen() {
  const [tab, setTab] = useState<Tool>('health');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const requestGps = useCallback(async () => {
    if (Platform.OS !== 'android') {
      return;
    }
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
    setGpsStatus(
      result === PermissionsAndroid.RESULTS.GRANTED
        ? 'GPS liberado'
        : 'Permissão de GPS negada: marcha e arrancada ficam sem velocidade',
    );
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.overline}>FUNÇÕES DO APP · SOMENTE LEITURA</Text>
        <Text style={styles.title}>Pilotagem</Text>
        <Text style={styles.note}>
          Dados derivados da telemetria real e do GPS do celular. Nenhuma função
          envia comando ao módulo.
        </Text>
        <Pressable accessibilityRole="button" onPress={requestGps} style={styles.gpsButton}>
          <Text style={styles.gpsButtonText}>Liberar GPS do celular</Text>
        </Pressable>
        {gpsStatus ? <Text style={styles.gpsStatus}>{gpsStatus}</Text> : null}
      </View>

      <View style={styles.tabs}>
        {TABS.map(item => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => setTab(item.id)}
            style={[styles.tab, tab === item.id && styles.tabActive]}>
            <Text
              style={[styles.tabText, tab === item.id && styles.tabTextActive]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.body}>
        {tab === 'health' ? <EngineHealthCard /> : null}
        {tab === 'gear' ? <GearEstimateCard /> : null}
        {tab === 'drag' ? <DragTimerPanel /> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.xs },
  overline: { ...typography.overline, color: colors.primary },
  title: { ...typography.title },
  note: { ...typography.caption },
  gpsButton: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  gpsButtonText: { ...typography.caption, color: colors.text, fontWeight: '700' },
  gpsStatus: { ...typography.caption, color: colors.accent },
  tabs: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  tabActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  tabText: { ...typography.caption, fontSize: 11, textAlign: 'center' },
  tabTextActive: { color: colors.text, fontWeight: '700' },
  body: { flex: 1 },
});
