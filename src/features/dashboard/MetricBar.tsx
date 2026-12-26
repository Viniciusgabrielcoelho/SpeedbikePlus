import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';

type MetricTone = 'primary' | 'warning' | 'danger' | 'neutral';

const TONE_COLORS: Record<MetricTone, string> = {
  primary: colors.primary,
  warning: colors.warning,
  danger: colors.danger,
  neutral: colors.muted,
};

/** Divisórias internas do trilho: dão o aspecto de escala de instrumento. */
const NOTCHES = 9;

interface MetricBarProps {
  label: string;
  value: string;
  /** Proporção de 0 a 1; sem valor desenha só o texto. */
  ratio?: number;
  tone?: MetricTone;
}

/**
 * Linha de métrica ao vivo: rótulo, valor grande à direita e barra fina
 * segmentada. Usada na telemetria do Painel para TPS, sonda e tensões.
 */
export function MetricBar({
  label,
  value,
  ratio,
  tone = 'primary',
}: MetricBarProps) {
  const clamped = Math.max(0, Math.min(1, ratio ?? 0));
  const color = TONE_COLORS[tone];
  const fill = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    Animated.timing(fill, {
      toValue: clamped,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [clamped, fill]);

  return (
    <View style={styles.row}>
      <View style={styles.header}>
        <View style={styles.labelWrap}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Text style={styles.label}>{label}</Text>
        </View>
        <Text style={[styles.value, { color }]}>{value}</Text>
      </View>
      {ratio !== undefined ? (
        <View style={styles.track}>
          <Animated.View
            style={[
              styles.fill,
              {
                width: fill.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', '100%'],
                }),
                backgroundColor: color,
              },
            ]}
          />
          <View pointerEvents="none" style={styles.notches}>
            {Array.from({ length: NOTCHES }, (_, index) => (
              <View key={`notch-${index}`} style={styles.notch} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  labelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
  },
  label: {
    ...typography.caption,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    fontSize: 10,
  },
  value: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.2,
  },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  notches: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 6,
    right: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  notch: {
    width: 1,
    height: '100%',
    backgroundColor: colors.bg,
    opacity: 0.65,
  },
});
