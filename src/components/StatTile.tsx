import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme';

export type StatTone = 'default' | 'primary' | 'warning' | 'danger' | 'accent';

interface StatTileProps {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  tone?: StatTone;
}

const toneColor: Record<StatTone, string> = {
  default: colors.text,
  primary: colors.primary,
  warning: colors.warning,
  danger: colors.danger,
  accent: colors.accent,
};

/** Cor do filete/LED; o tom neutro não compete com o número. */
const toneAccent: Record<StatTone, string> = {
  default: colors.muted,
  primary: colors.primary,
  warning: colors.warning,
  danger: colors.danger,
  accent: colors.accent,
};

/** Mini-instrumento: rótulo em caixa alta, valor grande e filete de cor. */
export function StatTile({
  label,
  value,
  unit,
  hint,
  tone = 'default',
}: StatTileProps) {
  return (
    <View style={styles.tile}>
      <View style={styles.topRow}>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <View
          style={[styles.toneDot, { backgroundColor: toneAccent[tone] }]}
        />
      </View>
      <View style={styles.valueRow}>
        <Text
          style={[styles.value, { color: toneColor[tone] }]}
          numberOfLines={1}>
          {value}
        </Text>
        {unit ? <Text style={styles.unit}>{unit}</Text> : null}
      </View>
      {hint ? (
        <Text style={styles.hint} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
      <View style={[styles.bar, { backgroundColor: toneAccent[tone] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minWidth: 140,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  label: {
    ...typography.overline,
    flexShrink: 1,
    letterSpacing: 1.4,
  },
  toneDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  value: {
    ...typography.metric,
    fontSize: 28,
    lineHeight: 32,
    flexShrink: 1,
  },
  unit: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    letterSpacing: 0.4,
  },
  hint: {
    ...typography.caption,
    fontSize: 11,
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    opacity: 0.9,
  },
});
