import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { colors, radius, typography } from '../../theme';
import { formatNumber } from './format';

const GAUGE_SIZE = 240;
const CENTER = GAUGE_SIZE / 2;
const START_ANGLE = 135; // canto inferior esquerdo
const SWEEP = 270; // arco aberto embaixo
const TICKS = 45;
const TICK_SPACING = SWEEP / TICKS;
const ARC_RADIUS = GAUGE_SIZE / 2 - 9;
const LABEL_RADIUS = ARC_RADIUS - 36;
const NEEDLE_TIP = 30;
const INNER_RING = GAUGE_SIZE - 64;

interface RpmGaugeProps {
  rpm: number;
  maxRpm: number;
  shiftRpm: number;
  active: boolean;
}

function polar(angleDeg: number, distance: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(rad) * distance, y: Math.sin(rad) * distance };
}

/** Cor da zona do arco: acento, amarelo (perto da troca) e vermelho (limite). */
function zoneColor(index: number, shiftIndex: number, redIndex: number): string {
  if (index >= redIndex) {
    return colors.danger;
  }
  if (index >= shiftIndex) {
    return colors.warning;
  }
  return colors.primary;
}

/**
 * Tacômetro em arco de 270° feito só com Views: cada segmento é um elemento
 * posicionado no topo de uma camada quadrada que gira ao redor do centro.
 * Escala numérica (×1000 rpm) desenhada com posicionamento polar.
 */
export function RpmGauge({ rpm, maxRpm, shiftRpm, active }: RpmGaugeProps) {
  const safeMax = maxRpm > 0 ? maxRpm : 12000;
  const ratio = Math.max(0, Math.min(1, rpm / safeMax));
  const activeTicks = active ? Math.round(ratio * TICKS) : 0;
  const shiftIndex = Math.max(
    2,
    Math.min(TICKS - 3, Math.round((shiftRpm / safeMax) * TICKS)),
  );
  const redIndex = Math.max(shiftIndex + 3, Math.round(TICKS * 0.9));
  const shiftReached = active && rpm >= shiftRpm;
  const redlineReached = active && rpm >= (redIndex / TICKS) * safeMax;
  const needleColor = redlineReached
    ? colors.danger
    : shiftReached
      ? colors.warning
      : colors.primary;
  const valueColor = redlineReached
    ? colors.danger
    : shiftReached
      ? colors.warning
      : colors.text;

  // Pulso no aviso de troca de marcha quando o limite é atingido.
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!shiftReached) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.35,
          duration: 260,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 260,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, shiftReached]);

  // Agulha animada acompanhando o RPM com suavidade.
  const animatedRatio = useRef(new Animated.Value(ratio)).current;
  useEffect(() => {
    Animated.timing(animatedRatio, {
      toValue: ratio,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [animatedRatio, ratio]);
  const needleRotation = animatedRatio.interpolate({
    inputRange: [0, 1],
    outputRange: [
      `${START_ANGLE + 90}deg`,
      `${START_ANGLE + SWEEP + 90}deg`,
    ],
  });

  const labelStep = safeMax > 6000 ? 2000 : 1000;
  const labels: number[] = [];
  for (let value = 0; value <= safeMax; value += labelStep) {
    labels.push(value);
  }

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`${Math.round(rpm)} RPM de ${safeMax}`}
      style={styles.gauge}>
      <View pointerEvents="none" style={styles.innerRing} />

      {Array.from({ length: TICKS }, (_, index) => {
        const filled = index < activeTicks;
        const major = index % 5 === 0 || index === TICKS - 1;
        const redline = index >= redIndex;
        return (
          <View
            key={`tick-${index}`}
            pointerEvents="none"
            style={[
              styles.layer,
              {
                transform: [
                  { rotate: `${START_ANGLE + index * TICK_SPACING + 90}deg` },
                ],
              },
            ]}>
            <View
              style={[
                styles.tick,
                major && styles.tickMajor,
                redline && styles.tickRedline,
                {
                  backgroundColor: zoneColor(index, shiftIndex, redIndex),
                  opacity: filled ? 1 : redline ? 0.34 : 0.16,
                  transform: [{ scale: filled ? 1 : 0.9 }],
                },
              ]}
            />
          </View>
        );
      })}

      {labels.map(label => {
        const angle =
          START_ANGLE + (Math.min(label, safeMax) / safeMax) * SWEEP;
        const pos = polar(angle, LABEL_RADIUS);
        return (
          <Text
            key={`label-${label}`}
            pointerEvents="none"
            style={[
              styles.scaleLabel,
              {
                left: CENTER + pos.x - 14,
                top: CENTER + pos.y - 7,
              },
            ]}>
            {label / 1000}
          </Text>
        );
      })}

      {active ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.layer, { transform: [{ rotate: needleRotation }] }]}>
          <View style={[styles.needleTail, { backgroundColor: needleColor }]} />
          <View style={[styles.needle, { borderBottomColor: needleColor }]} />
        </Animated.View>
      ) : null}

      <View pointerEvents="none" style={styles.hub}>
        <View style={styles.hubDot} />
      </View>

      <View style={styles.center} pointerEvents="none">
        <Text style={[styles.rpm, { color: valueColor }]}>
          {active ? formatNumber(rpm) : '---'}
        </Text>
        <Text style={styles.unit}>×1000 RPM</Text>
        <Animated.View
          style={[
            styles.shiftPill,
            shiftReached && styles.shiftPillReached,
            shiftReached && { opacity: pulse },
          ]}>
          <Text
            style={[
              styles.shiftHint,
              shiftReached && styles.shiftHintReached,
            ]}>
            {shiftReached
              ? 'TROQUE A MARCHA'
              : `Troca em ${formatNumber(shiftRpm)}`}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gauge: {
    width: GAUGE_SIZE,
    height: GAUGE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  innerRing: {
    position: 'absolute',
    width: INNER_RING,
    height: INNER_RING,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bg,
  },
  tick: {
    width: 3,
    height: 8,
    marginTop: 3,
    borderRadius: radius.sm / 2,
  },
  tickMajor: {
    height: 15,
    width: 4,
  },
  tickRedline: {
    height: 19,
    width: 4,
  },
  needle: {
    width: 0,
    height: 0,
    marginTop: NEEDLE_TIP,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderBottomWidth: CENTER - NEEDLE_TIP,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  needleTail: {
    position: 'absolute',
    top: CENTER,
    left: CENTER - 1,
    width: 2,
    height: 12,
    borderRadius: radius.pill,
    opacity: 0.8,
  },
  hub: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  scaleLabel: {
    position: 'absolute',
    width: 28,
    textAlign: 'center',
    ...typography.caption,
    fontSize: 9,
    letterSpacing: 0.5,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  center: {
    alignItems: 'center',
    gap: 2,
  },
  rpm: {
    fontSize: 46,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
    lineHeight: 52,
  },
  unit: {
    ...typography.caption,
    letterSpacing: 2.4,
    fontSize: 9,
    textTransform: 'uppercase',
  },
  shiftPill: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  shiftPillReached: {
    backgroundColor: colors.warningMuted,
    borderColor: colors.warning,
  },
  shiftHint: {
    ...typography.caption,
    fontSize: 9,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  shiftHintReached: {
    color: colors.warning,
    fontWeight: '700',
  },
});
