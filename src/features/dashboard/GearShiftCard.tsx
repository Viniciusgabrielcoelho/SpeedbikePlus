import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type DimensionValue,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button, Card } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import { formatNumber } from './format';

interface GearShiftCardProps {
  rpm: number;
  shiftRpm: number;
  connected: boolean;
  onAdjust: () => void;
}

export function GearShiftCard({
  rpm,
  shiftRpm,
  connected,
  onAdjust,
}: GearShiftCardProps) {
  const safeShift = shiftRpm > 0 ? shiftRpm : 9000;
  const progress = connected
    ? Math.min(100, Math.round((rpm / safeShift) * 100))
    : 0;
  const reached = connected && rpm >= safeShift;

  return (
    <Card
      title="Troca de marcha"
      subtitle={`Aviso ao atingir ${formatNumber(safeShift)} RPM.`}>
      {reached ? (
        <View style={styles.alert}>
          <MaterialCommunityIcons
            name="alert"
            size={22}
            color={colors.warning}
          />
          <View style={styles.alertTextWrap}>
            <Text style={styles.alertTitle}>Hora de trocar de marcha!</Text>
            <Text style={styles.alertText}>
              {formatNumber(rpm)} RPM atingiu o ponto configurado.
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Badge
            label={
              connected
                ? `${formatNumber(rpm)} RPM`
                : 'Aguardando conexão'
            }
          />
          <Text style={styles.muted}>
            {connected
              ? `${progress}% do ponto de troca`
              : 'Conecte o módulo para acompanhar o RPM.'}
          </Text>
        </View>
      )}

      <View style={styles.meter}>
        <View style={styles.track}>
          <View
            style={[
              styles.fill,
              {
                width: `${progress}%` as DimensionValue,
                backgroundColor: reached ? colors.warning : colors.primary,
              },
            ]}
          />
          <View style={styles.threshold} />
        </View>
        <View style={styles.scale}>
          <Text style={styles.scaleLabel}>0</Text>
          <Text style={styles.scaleLabel}>{formatNumber(safeShift)} RPM</Text>
        </View>
      </View>

      <Button
        label="Ajustar ponto de troca"
        variant="ghost"
        onPress={onAdjust}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  muted: {
    ...typography.caption,
    flex: 1,
    textAlign: 'right',
  },
  meter: {
    gap: 6,
  },
  track: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  threshold: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.warning,
    opacity: 0.9,
  },
  scale: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scaleLabel: {
    ...typography.caption,
    fontSize: 9,
    letterSpacing: 1,
    fontVariant: ['tabular-nums'],
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningMuted,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.warning,
    padding: spacing.md,
  },
  alertTextWrap: {
    flex: 1,
    gap: 2,
  },
  alertTitle: {
    ...typography.body,
    fontWeight: '700',
    color: colors.warning,
  },
  alertText: {
    ...typography.caption,
  },
});
