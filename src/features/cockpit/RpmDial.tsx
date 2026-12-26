import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { radius, spacing } from '../../theme';
import { CockpitCard } from './CockpitCard';
import { formatRpm } from './format';
import { cockpitColors, cockpitTypography } from './palette';

const TICKS = 48;
const SWEEP = 270;
const START_ANGLE = 135;
const TICK_SPACING = SWEEP / TICKS;

interface RpmDialProps {
  size: number;
  connected: boolean;
  rpm: number;
  maxRpm: number;
  shiftRpm: number;
  tps?: number;
  lambdaValue?: number;
  injection?: number;
  mapLabel: string;
  style?: StyleProp<ViewStyle>;
}

function polar(angleDeg: number, distance: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(rad) * distance, y: Math.sin(rad) * distance };
}

/** Arco de ticks 0..rpmMax com zona vermelha a partir de gearShiftRpm. */
export function RpmDial({
  size,
  connected,
  rpm,
  maxRpm,
  shiftRpm,
  tps,
  lambdaValue,
  injection,
  mapLabel,
  style,
}: RpmDialProps) {
  const safeMax = maxRpm > 0 ? maxRpm : 12000;
  const ratio = Math.max(0, Math.min(1, connected ? rpm / safeMax : 0));
  const activeTicks = connected ? Math.round(ratio * TICKS) : 0;
  const shiftIndex = Math.max(
    1,
    Math.min(TICKS - 1, Math.round((shiftRpm / safeMax) * TICKS)),
  );
  const center = size / 2;
  const labelRadius = center - 24;
  const smallDial = size < 200;
  const bigFont = Math.round(size * 0.22);
  const inRedline = connected && rpm >= shiftRpm;

  const labels: number[] = [];
  const step = safeMax > 6000 ? 2000 : 1000;
  for (let value = 0; value <= safeMax; value += step) {
    labels.push(value);
  }

  const rpmText = connected ? formatRpm(rpm) : '--';
  const rpmColor = inRedline ? cockpitColors.red : cockpitColors.text;
  const tpsText = connected && tps !== undefined ? `${Math.round(tps)}%` : '--';
  const injectionText =
    connected && injection !== undefined ? `${injection.toFixed(2)}` : '--';

  return (
    <CockpitCard
      title="TELEMETRIA"
      style={[styles.wrap, style]}
      contentStyle={styles.content}>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={
          connected ? `${Math.round(rpm)} RPM de ${safeMax}` : 'RPM indisponível'
        }
        style={[styles.dial, { width: size, height: size }]}>
        <View
          pointerEvents="none"
          style={[styles.dialGlow, { width: size - 20, height: size - 20 }]}
        />
        <View
          pointerEvents="none"
          style={[styles.outerRing, { width: size, height: size }]}
        />
        <View
          pointerEvents="none"
          style={[styles.accentRing, { width: size - 8, height: size - 8 }]}
        />
        <View
          pointerEvents="none"
          style={[styles.innerRing, { width: size - 18, height: size - 18 }]}
        />
        <View
          pointerEvents="none"
          style={[styles.innerCore, { width: size - 34, height: size - 34 }]}
        />
        <View
          pointerEvents="none"
          style={[styles.innerVignette, { width: size - 72, height: size - 72 }]}
        />

        {Array.from({ length: TICKS }, (_, index) => {
          const redline = index >= shiftIndex;
          const filled = index < activeTicks;
          const major = index % 4 === 0;
          const tickColor = redline
            ? filled
              ? cockpitColors.ember
              : cockpitColors.crimson
            : filled
              ? cockpitColors.red
              : '#6E7A8C';
          const tickOpacity = redline ? (filled ? 1 : 0.85) : filled ? 1 : 0.55;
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
              {redline ? <View style={styles.redlineGlow} /> : null}
              <View
                style={[
                  styles.tick,
                  major && styles.tickMajor,
                  { backgroundColor: tickColor, opacity: tickOpacity },
                ]}
              />
            </View>
          );
        })}

        {labels.map(label => {
          const angle = START_ANGLE + (label / safeMax) * SWEEP;
          const pos = polar(angle, labelRadius);
          return (
            <Text
              key={`label-${label}`}
              pointerEvents="none"
              style={[
                styles.scaleLabel,
                smallDial && styles.scaleLabelCompact,
                {
                  left: center + pos.x - 13,
                  top: center + pos.y - 7,
                },
              ]}>
              {label / 1000}
            </Text>
          );
        })}

        <View style={[styles.center, { width: size * 0.56 }]} pointerEvents="none">
          <Text
            style={[
              styles.rpm,
              smallDial && styles.rpmCompact,
              inRedline ? styles.rpmHot : styles.rpmNormal,
              {
                fontSize: bigFont,
                lineHeight: bigFont + 4,
                color: rpmColor,
              },
            ]}
            adjustsFontSizeToFit
            numberOfLines={1}>
            {rpmText}
          </Text>
          <Text style={[styles.rpmUnit, inRedline && styles.rpmUnitHot]}>
            RPM
          </Text>

          <View style={styles.dataRow}>
            <View pointerEvents="none" style={styles.dataTopLight} />
            <View style={styles.dataCell}>
              <Text style={styles.dataLabel}>TPS</Text>
              <Text style={styles.dataValue}>{tpsText}</Text>
            </View>
            {lambdaValue !== undefined && connected ? (
              <>
                <View style={styles.dataDivider} />
                <View style={styles.dataCell}>
                  <Text style={styles.dataLabel}>λ</Text>
                  <Text style={styles.dataValue}>{lambdaValue.toFixed(2)}</Text>
                </View>
              </>
            ) : null}
            <View style={styles.dataDivider} />
            <View style={styles.dataCell}>
              <Text style={styles.dataLabel}>INJ</Text>
              <Text style={styles.dataValue}>
                {injectionText}
                {injectionText !== '--' ? ' ms' : ''}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {!connected ? (
        <Text style={styles.connectHint}>
          Conecte o módulo para exibir telemetria
        </Text>
      ) : null}

      <View style={styles.footer}>
        <View pointerEvents="none" style={styles.footerAccent} />
        <View pointerEvents="none" style={styles.footerLight} />
        <View style={styles.footerCell}>
          <Text style={styles.footerLabel}>MAPA ATIVO</Text>
          <Text style={styles.footerValue} numberOfLines={1}>
            {mapLabel}
          </Text>
        </View>
        <View style={styles.footerRule} />
      </View>
    </CockpitCard>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  dial: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialGlow: {
    position: 'absolute',
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.red,
    opacity: 0.06,
  },
  outerRing: {
    position: 'absolute',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
  },
  accentRing: {
    position: 'absolute',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.28)',
  },
  innerRing: {
    position: 'absolute',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: cockpitColors.border,
    backgroundColor: cockpitColors.graphiteDeep,
  },
  innerCore: {
    position: 'absolute',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: cockpitColors.highlightSoft,
    backgroundColor: '#101318',
  },
  innerVignette: {
    position: 'absolute',
    borderRadius: radius.pill,
    backgroundColor: '#0A0C10',
    opacity: 0.6,
  },
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  redlineGlow: {
    width: 8,
    height: 20,
    marginTop: 1,
    borderRadius: 4,
    backgroundColor: cockpitColors.red,
    opacity: 0.24,
  },
  tick: {
    width: 2.5,
    height: 9,
    marginTop: 4,
    borderRadius: 2,
  },
  tickMajor: {
    width: 4,
    height: 15,
  },
  scaleLabel: {
    position: 'absolute',
    width: 26,
    textAlign: 'center',
    ...cockpitTypography.caption,
    fontSize: 10,
    fontWeight: '700',
    color: cockpitColors.textSoft,
    fontVariant: ['tabular-nums'],
  },
  scaleLabelCompact: {
    fontSize: 8,
  },
  center: {
    alignItems: 'center',
    gap: 2,
  },
  rpm: {
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  rpmCompact: {
    letterSpacing: -0.3,
  },
  rpmNormal: {
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
  },
  rpmHot: {
    textShadowColor: 'rgba(255, 59, 48, 0.55)',
  },
  rpmUnit: {
    ...cockpitTypography.overline,
    fontSize: 9,
    letterSpacing: 2.4,
    color: cockpitColors.muted,
  },
  rpmUnitHot: {
    color: cockpitColors.red,
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: cockpitColors.surfaceAlt,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
    overflow: 'hidden',
  },
  dataTopLight: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    backgroundColor: cockpitColors.highlight,
  },
  dataCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  dataDivider: {
    width: 1,
    height: 22,
    backgroundColor: cockpitColors.borderStrong,
  },
  dataLabel: {
    ...cockpitTypography.overline,
    fontSize: 8,
    letterSpacing: 1.1,
    color: cockpitColors.muted,
  },
  dataValue: {
    fontSize: 12,
    fontWeight: '800',
    color: cockpitColors.text,
    fontVariant: ['tabular-nums'],
  },
  connectHint: {
    ...cockpitTypography.caption,
    fontSize: 10,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: cockpitColors.graphiteRaised,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
    overflow: 'hidden',
  },
  footerAccent: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
    backgroundColor: cockpitColors.red,
  },
  footerLight: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: cockpitColors.highlight,
  },
  footerCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  footerLabel: {
    ...cockpitTypography.overline,
    fontSize: 9,
    letterSpacing: 1.6,
    color: cockpitColors.red,
  },
  footerValue: {
    ...cockpitTypography.value,
    fontSize: 16,
    color: cockpitColors.text,
  },
  footerRule: {
    width: 28,
    height: 2,
    borderRadius: 2,
    backgroundColor: cockpitColors.ember,
    opacity: 0.7,
  },
});
