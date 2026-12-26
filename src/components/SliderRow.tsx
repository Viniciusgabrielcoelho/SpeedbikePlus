import Slider from '@react-native-community/slider';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme';

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Casas decimais exibidas no valor (padrão 0). */
  precision?: number;
  disabled?: boolean;
  onValueChange?: (value: number) => void;
  onSlidingComplete?: (value: number) => void;
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  precision = 0,
  disabled = false,
  onValueChange,
  onSlidingComplete,
}: SliderRowProps) {
  return (
    <View style={[styles.wrapper, disabled && styles.wrapperDisabled]}>
      <View style={styles.header}>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <View style={styles.valueChip}>
          <Text style={[styles.value, disabled && styles.valueDisabled]}>
            {value.toFixed(precision)}
            {unit ? ` ${unit}` : ''}
          </Text>
        </View>
      </View>
      <Slider
        value={value}
        minimumValue={min}
        maximumValue={max}
        step={step}
        disabled={disabled}
        minimumTrackTintColor={disabled ? colors.muted : colors.primary}
        maximumTrackTintColor={colors.border}
        thumbTintColor={disabled ? colors.muted : colors.primary}
        onValueChange={onValueChange}
        onSlidingComplete={onSlidingComplete}
      />
      <View style={styles.scale}>
        <Text style={styles.scaleLabel}>
          {min.toFixed(precision)}
          {unit ? ` ${unit}` : ''}
        </Text>
        <Text style={styles.scaleLabel}>
          {max.toFixed(precision)}
          {unit ? ` ${unit}` : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  wrapperDisabled: {
    opacity: 0.55,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  label: {
    ...typography.caption,
    flexShrink: 1,
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  valueChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.35)',
    backgroundColor: colors.primaryMuted,
  },
  value: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  valueDisabled: {
    color: colors.muted,
  },
  scale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  scaleLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: colors.muted,
    letterSpacing: 0.6,
    fontVariant: ['tabular-nums'],
  },
});
