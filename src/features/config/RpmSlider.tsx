import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { SliderRow } from '../../components';
import { colors, spacing, typography } from '../../theme';
import { formatRpm } from './format';

interface RpmSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  helper?: string;
  onValueChange: (value: number) => void;
}

const MARK_COUNT = 4;

function markAlignment(index: number, total: number): ViewStyle['alignItems'] {
  if (index === 0) {
    return 'flex-start';
  }
  if (index === total - 1) {
    return 'flex-end';
  }
  return 'center';
}

/**
 * Slider de RPM com escala de marcações abaixo: cada marca acende quando o
 * valor configurado já passou por ela, como em um conta-giros.
 */
export function RpmSlider({
  label,
  value,
  min,
  max,
  step = 100,
  disabled = false,
  helper,
  onValueChange,
}: RpmSliderProps) {
  const marks = Array.from({ length: MARK_COUNT }, (_, index) =>
    Math.round((min + ((max - min) * index) / (MARK_COUNT - 1)) / step) * step,
  ).filter((mark, index, list) => list.indexOf(mark) === index);

  return (
    <View style={styles.wrapper}>
      <SliderRow
        label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        unit="RPM"
        disabled={disabled}
        onValueChange={onValueChange}
      />
      <View style={styles.marks}>
        {marks.map((mark, index) => {
          const active = value >= mark;
          return (
            <View
              key={mark}
              style={[
                styles.markItem,
                { alignItems: markAlignment(index, marks.length) },
              ]}>
              <View
                style={[
                  styles.tick,
                  active && !disabled && styles.tickActive,
                  disabled && styles.tickDisabled,
                ]}
              />
              <Text
                style={[
                  styles.mark,
                  active && !disabled && styles.markActive,
                  disabled && styles.markDisabled,
                ]}>
                {formatRpm(mark)}
              </Text>
            </View>
          );
        })}
      </View>
      {helper ? (
        <View style={styles.helperRow}>
          <MaterialCommunityIcons
            name="information-outline"
            size={14}
            color={colors.muted}
          />
          <Text style={styles.helper}>{helper}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  marks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -spacing.xs,
  },
  markItem: {
    gap: 3,
  },
  tick: {
    width: 2,
    height: 6,
    borderRadius: 1,
    backgroundColor: colors.border,
  },
  tickActive: {
    height: 9,
    backgroundColor: colors.primary,
  },
  tickDisabled: {
    backgroundColor: colors.borderStrong,
  },
  mark: {
    ...typography.caption,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  markActive: {
    color: colors.primary,
  },
  markDisabled: {
    color: colors.muted,
  },
  helperRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  helper: {
    ...typography.caption,
    flex: 1,
    lineHeight: 16,
  },
});
