import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../../theme';

interface ProgressBarProps {
  /** Valor entre 0 e 1. */
  progress: number;
  tone?: 'primary' | 'danger';
}

/**
 * Barra de progresso do instrumento: trilho escuro com borda e preenchimento
 * luminoso na cor do estado.
 */
export function ProgressBar({ progress, tone = 'primary' }: ProgressBarProps) {
  const clamped = Math.min(1, Math.max(0, progress));
  const percent = Math.round(clamped * 100);
  const color = tone === 'danger' ? colors.danger : colors.primary;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.track}>
      <View
        style={[
          styles.fill,
          {
            width: `${clamped * 100}%` as `${number}%`,
            backgroundColor: color,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
});
