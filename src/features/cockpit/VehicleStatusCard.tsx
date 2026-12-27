import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { voltageToPercent } from '../dashboard/battery';
import { radius, spacing } from '../../theme';
import { CockpitCard } from './CockpitCard';
import { cockpitColors, cockpitTypography } from './palette';

interface VehicleStatusCardProps {
  connected: boolean;
  voltage: number;
  temperature: number;
  style?: StyleProp<ViewStyle>;
}

/** Status real do veículo: tensão da bateria e temperatura do motor (ECT). */
export function VehicleStatusCard({
  connected,
  voltage,
  temperature,
  style,
}: VehicleStatusCardProps) {
  const hasBattery = connected && voltage > 0;
  const hasTemperature = connected && temperature > 0;
  const batteryPercent = hasBattery ? voltageToPercent(voltage) : null;

  return (
    <CockpitCard title="VEHICLE STATUS" style={style} contentStyle={styles.tiles}>
      <View style={styles.tile}>
        <View pointerEvents="none" style={styles.tileLight} />
        <View style={[styles.iconWrap, styles.batteryIcon]}>
          <Ionicons
            name="battery-charging-outline"
            size={22}
            color={cockpitColors.green}
          />
        </View>
        <View style={styles.tileText}>
          <Text style={styles.tileLabel}>BATERIA</Text>
          <Text style={[styles.tileValue, styles.batteryValue]}>
            {batteryPercent !== null ? `${batteryPercent}%` : '--'}
          </Text>
          <Text style={styles.tileHint} numberOfLines={1}>
            {hasBattery ? `${voltage.toFixed(1)} V · estimada` : 'sem leitura'}
          </Text>
        </View>
      </View>

      <View style={styles.tile}>
        <View pointerEvents="none" style={styles.tileLight} />
        <View style={[styles.iconWrap, styles.tempIcon]}>
          <Ionicons
            name="thermometer-outline"
            size={22}
            color={cockpitColors.purple}
          />
        </View>
        <View style={styles.tileText}>
          <Text style={styles.tileLabel}>TEMPERATURA DO MOTOR</Text>
          <Text style={styles.tileValue}>
            {hasTemperature ? `${Math.round(temperature)} °C` : '--'}
          </Text>
          <Text style={styles.tileHint} numberOfLines={1}>
            {hasTemperature ? 'sensor ECT' : 'sem leitura'}
          </Text>
        </View>
      </View>
    </CockpitCard>
  );
}

const styles = StyleSheet.create({
  tiles: {
    flex: 1,
    gap: spacing.sm,
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: cockpitColors.surfaceAlt,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
    overflow: 'hidden',
  },
  tileLight: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: cockpitColors.highlight,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  batteryIcon: {
    backgroundColor: cockpitColors.greenMuted,
    borderColor: 'rgba(0, 230, 118, 0.28)',
  },
  tempIcon: {
    backgroundColor: cockpitColors.purpleMuted,
    borderColor: 'rgba(167, 139, 250, 0.28)',
  },
  tileText: {
    flex: 1,
    gap: 2,
  },
  tileLabel: {
    ...cockpitTypography.overline,
    fontSize: 9,
    letterSpacing: 1.5,
  },
  tileValue: {
    ...cockpitTypography.value,
    fontSize: 21,
    letterSpacing: -0.3,
  },
  batteryValue: {
    color: cockpitColors.green,
  },
  tileHint: {
    ...cockpitTypography.caption,
    fontSize: 10,
    color: cockpitColors.muted,
  },
});
