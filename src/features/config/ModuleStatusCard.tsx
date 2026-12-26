import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Badge, Card, StatTile } from '../../components';
import { useSettingsStore } from '../../store/useSettingsStore';
import { colors, spacing } from '../../theme';
import { moduleStatusMock } from './moduleMock';

export function ModuleStatusCard() {
  const firmwareVersion = useSettingsStore(
    state => state.moduleFirmwareVersion,
  );

  const batteryLow = moduleStatusMock.motorcycleBattery < 12;
  const moduleBatteryLow = moduleStatusMock.moduleBattery < 30;

  return (
    <Card
      title="Estado do módulo"
      subtitle={`Nº de série ${moduleStatusMock.serial}`}>
      <View style={styles.badges}>
        <View style={styles.liveDot} />
        <Badge label="Simulador" tone="accent" />
        <Badge label={moduleStatusMock.hardwareRevision} tone="neutral" />
      </View>
      <View style={styles.rule} />
      <View style={styles.grid}>
        <StatTile
          label="Bateria da moto"
          value={moduleStatusMock.motorcycleBattery.toFixed(1)}
          unit="V"
          hint="Tensão da bateria do veículo"
          tone={batteryLow ? 'warning' : 'default'}
        />
        <StatTile
          label="Bateria do módulo"
          value={moduleStatusMock.moduleBattery}
          unit="%"
          hint="Carga interna do módulo"
          tone={moduleBatteryLow ? 'warning' : 'default'}
        />
        <StatTile
          label="Firmware"
          value={`v${firmwareVersion}`}
          hint="Versão instalada no módulo"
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
    backgroundColor: colors.primary,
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
