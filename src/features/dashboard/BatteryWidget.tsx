import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button, Card } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import {
  batteryColor,
  batteryHealth,
  batteryHealthTone,
  moduleBatteryPercent,
  voltageToPercent,
} from './battery';

interface BatteryWidgetProps {
  voltage: number;
  connected: boolean;
  onOpenMaintenance: () => void;
}

/** Células da barra segmentada de carga. */
const SEGMENTS = 14;

/** Ícone de bateria mais próximo do nível estimado (MDI: battery-10..90). */
function batteryIcon(hasReading: boolean, percent: number): string {
  if (!hasReading) {
    return 'battery-outline';
  }
  if (percent >= 90) {
    return 'battery';
  }
  const level = Math.max(10, Math.min(80, Math.round(percent / 10) * 10));
  return `battery-${level}`;
}

export function BatteryWidget({
  voltage,
  connected,
  onOpenMaintenance,
}: BatteryWidgetProps) {
  const hasReading = connected && voltage > 0;
  const percent = hasReading ? voltageToPercent(voltage) : 0;
  const modulePercent = hasReading ? moduleBatteryPercent(voltage) : 0;
  const health = batteryHealth(voltage);
  const barColor = batteryColor(health);
  const filledSegments = Math.round((percent / 100) * SEGMENTS);

  return (
    <Card
      title="Bateria da moto"
      subtitle="Evite ficar na mão. Verifique o estado da bateria da sua moto.">
      <View style={styles.header}>
        <View
          style={[
            styles.iconWrap,
            hasReading && { borderColor: barColor },
          ]}>
          <MaterialCommunityIcons
            name={batteryIcon(hasReading, percent)}
            size={26}
            color={hasReading ? barColor : colors.muted}
          />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.overline}>Carga estimada</Text>
          <Text style={[styles.percent, hasReading && { color: barColor }]}>
            {hasReading ? `${percent}%` : '--'}
          </Text>
        </View>
        {hasReading ? (
          <Badge label={health} tone={batteryHealthTone(health)} />
        ) : (
          <Badge label="Sem leitura" />
        )}
      </View>

      <View style={styles.segments}>
        {Array.from({ length: SEGMENTS }, (_, index) => {
          const on = hasReading && index < filledSegments;
          return (
            <View
              key={`segment-${index}`}
              style={[
                styles.segment,
                {
                  backgroundColor: on ? barColor : colors.surfaceAlt,
                  opacity: on ? 1 : 0.9,
                },
              ]}
            />
          );
        })}
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.meta}>
          {hasReading
            ? `${voltage.toFixed(1)} V na linha da moto`
            : 'Conecte o módulo para ler a tensão.'}
        </Text>
        <View style={styles.moduleRow}>
          <MaterialCommunityIcons name="chip" size={12} color={colors.muted} />
          <Text style={styles.meta}>
            Módulo: {hasReading ? `${modulePercent}%` : '--'}
          </Text>
        </View>
      </View>

      <Button
        label="Ver manutenção"
        variant="secondary"
        onPress={onOpenMaintenance}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  overline: {
    ...typography.overline,
    fontSize: 9,
    letterSpacing: 1.4,
  },
  percent: {
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.3,
  },
  segments: {
    flexDirection: 'row',
    gap: 3,
  },
  segment: {
    flex: 1,
    height: 10,
    borderRadius: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  moduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  meta: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
  },
});
