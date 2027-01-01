/**
 * Painel autônomo de Saúde do Motor (função 3, app-only).
 * Sem imports de navegação nem BLE: apenas lê `useEngineHealth()` e permite
 * editar limites. Valores ausentes aparecem como `--`.
 */

import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';
import { formatOrUnknown } from '../telemetry/contract';
import { DEFAULT_ENGINE_HEALTH_LIMITS } from './limits';
import { useEngineHealth } from './useEngineHealth';
import type { EngineHealthLimits } from './limits';

const ENGINE_STATE_LABELS: Record<string, string> = {
  unknown: 'Sem leitura',
  off: 'Motor desligado',
  cranking: 'Partida',
  starting: 'Aquecendo',
  running: 'Motor ligado',
};

interface LimitField {
  key: keyof EngineHealthLimits;
  label: string;
  unit: string;
  digits: number;
}

const LIMIT_FIELDS: readonly LimitField[] = [
  { key: 'dutyWarningPct', label: 'Duty warning', unit: '%', digits: 0 },
  { key: 'dutyDangerPct', label: 'Duty danger', unit: '%', digits: 0 },
  { key: 'tempWarningC', label: 'Temp warning', unit: '°C', digits: 0 },
  { key: 'tempDangerC', label: 'Temp danger', unit: '°C', digits: 0 },
  { key: 'batteryOffLowV', label: 'Bateria desligado', unit: 'V', digits: 1 },
  { key: 'batteryRunningLowV', label: 'Bateria ligado', unit: 'V', digits: 1 },
  { key: 'batteryOverV', label: 'Sobretensão', unit: 'V', digits: 1 },
  { key: 'batterySustainMs', label: 'Bateria sustentada', unit: 'ms', digits: 0 },
  { key: 'cooldownMs', label: 'Cooldown', unit: 'ms', digits: 0 },
];

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metricTile}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

export function EngineHealthCard() {
  const { snapshot, limits, events, sensorEvents, setLimit, restoreDefaults, clearEvents } =
    useEngineHealth();
  const [drafts, setDrafts] = useState<Partial<Record<keyof EngineHealthLimits, string>>>({});

  const levelColor = (level: string | undefined) =>
    level === 'danger'
      ? colors.danger
      : level === 'warning'
        ? colors.warning
        : colors.success;

  const commitLimit = (field: LimitField, text: string) => {
    setDrafts(prev => ({ ...prev, [field.key]: text }));
    const cleaned = text.replace(',', '.');
    const parsed = Number(cleaned);
    if (cleaned.trim() === '' || !Number.isFinite(parsed)) {
      return;
    }
    const raw = field.unit === 'ms' ? Math.round(parsed) : parsed;
    setLimit(field.key, raw as never);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.overline}>SAÚDE DO MOTOR · SOMENTE LEITURA</Text>
      <Text style={styles.title}>Saúde do motor</Text>
      <Text style={styles.note}>
        Duty cycle = injeção (ms) × RPM × injeções/volta ÷ 600 (4T: ÷ 1200).
        Limites de temperatura dependem do sensor e devem ser calibrados na bancada.
      </Text>

      <View style={styles.metricRow}>
        <Metric
          label="Duty cycle"
          value={
            snapshot?.dutyCyclePct === null || !snapshot
              ? '--'
              : `${formatOrUnknown(snapshot.dutyCyclePct, 1)} %`
          }
        />
        <Metric label="RPM" value={formatOrUnknown(snapshot?.rpm ?? null, 0)} />
        <Metric label="TPS" value={formatOrUnknown(snapshot?.tpsPct ?? null, 0)} />
      </View>
      <View style={styles.metricRow}>
        <Metric
          label="Temperatura"
          value={
            snapshot?.engineTempC === null || !snapshot
              ? '--'
              : `${formatOrUnknown(snapshot.engineTempC, 0)} °C`
          }
        />
        <Metric
          label="Bateria"
          value={
            snapshot?.batteryV === null || !snapshot
              ? '--'
              : `${formatOrUnknown(snapshot.batteryV, 1)} V`
          }
        />
        <Metric
          label="Estado"
          value={ENGINE_STATE_LABELS[snapshot?.engineState ?? 'unknown']}
        />
      </View>

      <View style={styles.levelRow}>
        {(['temperature', 'duty', 'batteryLow', 'batteryOver'] as const).map(ch => (
          <View key={ch} style={styles.levelPill}>
            <View
              style={[
                styles.levelDot,
                { backgroundColor: levelColor(snapshot?.levels[ch]) },
              ]}
            />
            <Text style={styles.levelText}>{ch}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Limites configuráveis</Text>
      {LIMIT_FIELDS.map(field => {
        const value = drafts[field.key] ?? String(limits[field.key]);
        return (
          <View key={field.key} style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>
              {field.label} ({field.unit})
            </Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={value}
              onChangeText={text => commitLimit(field, text)}
              accessibilityLabel={field.label}
            />
          </View>
        );
      })}
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => {
          setDrafts({});
          restoreDefaults();
        }}
        style={styles.button}>
        <Text style={styles.buttonText}>Restaurar padrões</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Suspeita de sensor (não é alerta de motor)</Text>
      {snapshot && snapshot.sensorKinds.length > 0 ? (
        snapshot.sensorKinds.map(kind => (
          <Text key={kind} style={styles.sensorLine}>
            {kind}
          </Text>
        ))
      ) : (
        <Text style={styles.note}>Nenhuma suspeita ativa.</Text>
      )}
      {sensorEvents.length > 0 ? (
        <View style={styles.card}>
          {sensorEvents.slice(0, 10).map(event => (
            <Text key={event.id} style={styles.eventLine}>
              {event.label}: {event.detail}
              {event.durationMs === null
                ? ' · em andamento'
                : ` · ${(event.durationMs / 1000).toFixed(1)} s`}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={styles.historyHeader}>
        <Text style={styles.sectionTitle}>Episódios de alerta</Text>
        {events.length > 0 ? (
          <TouchableOpacity accessibilityRole="button" onPress={clearEvents}>
            <Text style={styles.clearText}>Limpar</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {events.length === 0 ? (
        <Text style={styles.note}>Nenhum episódio registrado.</Text>
      ) : (
        <View style={styles.card}>
          {events.slice(0, 20).map(event => (
            <View key={event.id} style={styles.eventRow}>
              <Text
                style={[
                  styles.eventTitle,
                  { color: levelColor(event.severity) },
                ]}>
                {event.title}
              </Text>
              <Text style={styles.eventLine}>{event.summary}</Text>
            </View>
          ))}
        </View>
      )}

      <Text style={styles.note}>
        Padrões atuais: duty {DEFAULT_ENGINE_HEALTH_LIMITS.dutyWarningPct}%/
        {DEFAULT_ENGINE_HEALTH_LIMITS.dutyDangerPct}%, bateria desligado{' '}
        {DEFAULT_ENGINE_HEALTH_LIMITS.batteryOffLowV.toFixed(1)} V, ligado{' '}
        {DEFAULT_ENGINE_HEALTH_LIMITS.batteryRunningLowV.toFixed(1)} V,
        sobretensão {DEFAULT_ENGINE_HEALTH_LIMITS.batteryOverV.toFixed(1)} V.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  overline: { ...typography.overline, color: colors.primary },
  title: { ...typography.title },
  note: { ...typography.caption, lineHeight: 18 },
  sectionTitle: { ...typography.subtitle, marginTop: spacing.sm },
  metricRow: { flexDirection: 'row', gap: spacing.sm },
  metricTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 2,
  },
  metricLabel: { ...typography.overline, fontSize: 8 },
  metricValue: { ...typography.subtitle, fontVariant: ['tabular-nums'] },
  levelRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  levelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  levelDot: { width: 8, height: 8, borderRadius: 4 },
  levelText: { ...typography.caption, fontSize: 10 },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  fieldLabel: { ...typography.caption, flex: 1 },
  input: {
    ...typography.caption,
    color: colors.text,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minWidth: 84,
    textAlign: 'right',
  },
  button: {
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  buttonText: { ...typography.caption, color: colors.text, fontWeight: '700' },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  clearText: { ...typography.caption, color: colors.danger, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  eventRow: { gap: 2 },
  eventTitle: { ...typography.caption, fontWeight: '700' },
  eventLine: { ...typography.caption },
  sensorLine: { ...typography.caption, color: colors.warning },
});
