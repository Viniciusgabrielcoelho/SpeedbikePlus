import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { radius, spacing } from '../../theme';
import { cockpitColors, cockpitShadows, cockpitTypography } from './palette';

interface CockpitTopBarProps {
  time: string;
  connected: boolean;
  connecting: boolean;
  batteryPercent: number | null;
}

/** Cabeçalho de identidade: SPEEDBIKE+ • COCKPIT, hora, BLE e bateria do módulo. */
export function CockpitTopBar({
  time,
  connected,
  connecting,
  batteryPercent,
}: CockpitTopBarProps) {
  const bleLabel = connected
    ? 'BLE'
    : connecting
      ? 'CONECTANDO'
      : 'SEM MÓDULO';
  const bleTone = connected
    ? cockpitColors.green
    : connecting
      ? cockpitColors.amber
      : cockpitColors.muted;
  const batteryFill =
    batteryPercent !== null
      ? Math.max(0, Math.min(100, batteryPercent)) / 100
      : 0;

  return (
    <View style={styles.bar}>
      <View pointerEvents="none" style={styles.topLight} />
      <View pointerEvents="none" style={styles.redFilete} />
      <View pointerEvents="none" style={styles.warmWash} />

      <View style={styles.identityRow}>
        <View style={styles.identity}>
          <Text style={styles.brand}>SPEEDBIKE+</Text>
          <Text style={styles.dot}>•</Text>
          <Text style={styles.section}>COCKPIT</Text>
        </View>
        <Text style={styles.time}>{time}</Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.statusRow}>
        <View style={styles.bleBadge}>
          <View style={[styles.bleDot, { backgroundColor: bleTone }]} />
          <Text style={[styles.bleText, { color: bleTone }]}>{bleLabel}</Text>
        </View>

        <View style={styles.icons}>
          <Ionicons
            name="bluetooth-outline"
            size={15}
            color={connected ? cockpitColors.green : cockpitColors.muted}
          />
          <Ionicons
            name="cellular-outline"
            size={16}
            color={cockpitColors.textSoft}
          />
          <View style={styles.battery}>
            {batteryFill > 0 ? (
              <View
                style={[
                  styles.batteryFill,
                  { width: `${Math.round(batteryFill * 100)}%` as `${number}%` },
                ]}
              />
            ) : null}
            <View style={styles.batteryCap} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: cockpitColors.graphiteRaised,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
    overflow: 'hidden',
    ...cockpitShadows.card,
  },
  topLight: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: cockpitColors.highlight,
  },
  redFilete: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
    backgroundColor: cockpitColors.red,
  },
  warmWash: {
    position: 'absolute',
    top: -34,
    right: -24,
    width: 130,
    height: 90,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.crimson,
    opacity: 0.14,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brand: {
    ...cockpitTypography.overline,
    fontSize: 11,
    letterSpacing: 2,
    color: cockpitColors.red,
  },
  dot: {
    fontSize: 11,
    color: cockpitColors.ember,
  },
  section: {
    ...cockpitTypography.overline,
    fontSize: 10,
    letterSpacing: 2,
    color: cockpitColors.text,
  },
  time: {
    ...cockpitTypography.value,
    fontSize: 14,
    letterSpacing: 0.4,
    color: cockpitColors.text,
  },
  divider: {
    height: 1,
    backgroundColor: cockpitColors.border,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  bleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.graphiteDeep,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
  },
  bleDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  bleText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  icons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  battery: {
    width: 22,
    height: 11,
    borderWidth: 1,
    borderColor: cockpitColors.muted,
    borderRadius: 3,
    padding: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  batteryFill: {
    height: '100%',
    backgroundColor: cockpitColors.green,
    borderRadius: 1,
  },
  batteryCap: {
    position: 'absolute',
    right: -3,
    top: 2,
    width: 2,
    height: 5,
    backgroundColor: cockpitColors.muted,
    borderRadius: 1,
  },
});
