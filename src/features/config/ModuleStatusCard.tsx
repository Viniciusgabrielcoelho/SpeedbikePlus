import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Badge, Card, StatTile } from '../../components';
import {
  moduleBatteryPercent,
  useBleSession,
  voltageToPercent,
} from '../dashboard';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useSyncStatusStore } from '../../store/useSyncStatusStore';
import { colors, spacing } from '../../theme';

export function ModuleStatusCard() {
  const { connected, connecting, device, telemetry } = useBleSession();
  const firmwareVersion = useSettingsStore(
    state => state.moduleFirmwareVersion,
  );
  const syncStatus = useSyncStatusStore(state => state.status);

  const hasVoltage = connected && telemetry.battery > 0;
  const bikeBattery = hasVoltage ? voltageToPercent(telemetry.battery) : null;
  const moduleBattery = hasVoltage
    ? moduleBatteryPercent(telemetry.battery)
    : null;

  return (
    <Card
      title="Estado do módulo"
      subtitle={`Dispositivo ${device?.name ?? 'não conectado'}`}>
      <View style={styles.badges}>
        <View
          style={[
            styles.liveDot,
            { backgroundColor: connected ? colors.success : colors.muted },
          ]}
        />
        <Badge
          label={connected ? 'Conectado' : connecting ? 'Conectando' : 'Desconectado'}
          tone={connected ? 'success' : connecting ? 'warning' : 'neutral'}
        />
        {connected && syncStatus !== 'idle' ? (
          <Badge
            label={
              syncStatus === 'syncing'
                ? 'Sincronizando'
                : syncStatus === 'error'
                  ? 'Erro de sync'
                  : 'Sincronizado'
            }
            tone={
              syncStatus === 'error'
                ? 'danger'
                : syncStatus === 'syncing'
                  ? 'warning'
                  : 'success'
            }
          />
        ) : null}
      </View>
      <View style={styles.rule} />
      <View style={styles.grid}>
        <StatTile
          label="Bateria da moto"
          value={bikeBattery !== null ? `${bikeBattery}` : '--'}
          unit="%"
          hint={
            hasVoltage
              ? `${telemetry.battery.toFixed(1)} V`
              : 'sem leitura'
          }
          tone={bikeBattery !== null && bikeBattery < 30 ? 'warning' : 'default'}
        />
        <StatTile
          label="Bateria do módulo"
          value={moduleBattery !== null ? `${moduleBattery}` : '--'}
          unit="%"
          hint="Estimada pela tensão"
          tone={
            moduleBattery !== null && moduleBattery < 30
              ? 'warning'
              : 'default'
          }
        />
        <StatTile
          label="Firmware"
          value={`v${firmwareVersion}`}
          hint="registrado no app"
          tone="primary"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  rule: {
    height: 1,
    backgroundColor: colors.border,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
