import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'accent';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

const palette: Record<
  BadgeTone,
  { background: string; border: string; text: string }
> = {
  neutral: {
    background: colors.surfaceAlt,
    border: colors.border,
    text: colors.muted,
  },
  success: {
    background: colors.successMuted,
    border: 'rgba(0, 230, 118, 0.35)',
    text: colors.success,
  },
  warning: {
    background: colors.warningMuted,
    border: 'rgba(255, 176, 32, 0.35)',
    text: colors.warning,
  },
  danger: {
    background: colors.dangerMuted,
    border: 'rgba(255, 69, 58, 0.35)',
    text: colors.danger,
  },
  accent: {
    background: colors.accentMuted,
    border: 'rgba(255, 148, 77, 0.35)',
    text: colors.accent,
  },
};

/** Etiqueta de status: ponto colorido + texto em caixa alta. */
export function Badge({ label, tone = 'neutral' }: BadgeProps) {
  const toneColors = palette[tone];
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: toneColors.background,
          borderColor: toneColors.border,
        },
      ]}>
      <View style={[styles.dot, { backgroundColor: toneColors.text }]} />
      <Text style={[styles.label, { color: toneColors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 24,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
});
