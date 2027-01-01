/**
 * Painel autônomo do cronômetro de arrancada.
 * Speedbike+ · React Native/TypeScript · app-only.
 *
 * Sem imports de navegação: renderiza somente o modelo de view do hook e
 * dispara ações. Botão grande para uso com a moto parada; nenhum toque é
 * exigido durante a passagem.
 */

import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';
import { useDragTimer } from './useDragTimer';
import {
  DRAG_MODE_ORDER,
  MODE_LABELS,
  type DragPassView,
  type DragTimerViewState,
} from './viewModel';

function signalStyle(signal: DragTimerViewState['signal']) {
  switch (signal) {
    case 'green':
    case 'running':
      return { background: colors.successMuted, border: colors.success, text: colors.success };
    case 'wait':
      return { background: colors.warningMuted, border: colors.warning, text: colors.warning };
    default:
      return { background: colors.surfaceAlt, border: colors.border, text: colors.muted };
  }
}

function MetricRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metricRow}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function PassRow({
  pass,
  onDelete,
}: {
  pass: DragPassView;
  onDelete: (id: string) => void;
}) {
  return (
    <View style={styles.passRow}>
      <View style={styles.passHeader}>
        <View style={styles.passHeaderText}>
          <Text style={styles.passMode}>
            {pass.modeLabel}{' '}
            {pass.isBest ? <Text style={styles.bestBadge}>MELHOR</Text> : null}
          </Text>
          <Text style={styles.passDate}>{pass.dateTimeLabel}</Text>
        </View>
        <Text style={styles.passTime}>{pass.timeLabel}</Text>
      </View>
      <Text style={styles.passDetail}>
        Reação: {pass.reactionLabel} · 0–30: {pass.s0to30Label} · 0–60:{' '}
        {pass.s0to60Label}
      </Text>
      <Text style={styles.passDetail}>
        Máx: {pass.maxSpeedLabel} / {pass.maxRpmLabel} · Temp:{' '}
        {pass.engineTempLabel} · Mapa: {pass.activeMapLabel} · GPS:{' '}
        {pass.gpsAccuracyLabel}
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Apagar passagem ${pass.dateTimeLabel}`}
        style={styles.deleteButton}
        onPress={() => onDelete(pass.id)}>
        <Text style={styles.deleteText}>Apagar passagem</Text>
      </TouchableOpacity>
    </View>
  );
}

export function DragTimerPanel() {
  const view = useDragTimer();
  const signal = signalStyle(view.signal);
  const inProgress =
    view.phase === 'armed' ||
    view.phase === 'waiting' ||
    view.phase === 'green' ||
    view.phase === 'running';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.overline}>CRONÔMETRO DE ARRANCADA</Text>
      <Text style={styles.title}>Arrancada</Text>
      <Text style={styles.note}>{view.limitationText}</Text>

      <View style={styles.modeRow}>
        {DRAG_MODE_ORDER.map(mode => {
          const selected = view.mode === mode;
          return (
            <TouchableOpacity
              key={mode}
              accessibilityRole="button"
              disabled={inProgress}
              onPress={() => view.actions.setMode(mode)}
              style={[styles.modeChip, selected && styles.modeChipActive]}>
              <Text
                style={[
                  styles.modeChipText,
                  selected && styles.modeChipTextActive,
                ]}>
                {MODE_LABELS[mode]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {view.mode === 'reaction' ? (
        <Text style={styles.disclaimer}>{view.reactionDisclaimer}</Text>
      ) : null}

      <View
        style={[
          styles.signalBox,
          { backgroundColor: signal.background, borderColor: signal.border },
        ]}>
        <Text
          style={[styles.signalHeadline, { color: signal.text }]}
          numberOfLines={1}>
          {view.headline}
        </Text>
        <Text style={styles.signalSubline}>{view.subline}</Text>
        <View style={styles.liveRow}>
          <Text style={styles.liveLabel}>GPS</Text>
          <Text style={styles.liveValue}>{view.speedLabel}</Text>
          <Text style={styles.liveLabel}>RPM</Text>
          <Text style={styles.liveValue}>{view.rpmLabel}</Text>
          <Text style={styles.liveLabel}>PRECISÃO</Text>
          <Text style={styles.liveValue}>{view.accuracyLabel}</Text>
        </View>
      </View>

      {inProgress ? (
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.cancelButton}
          onPress={view.actions.cancel}>
          <Text style={styles.cancelText}>CANCELAR PASSAGEM</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: !view.canArm }}
          disabled={!view.canArm}
          style={[styles.armButton, !view.canArm && styles.armButtonDisabled]}
          onPress={view.actions.arm}>
          <Text style={styles.armButtonText}>{view.armButtonLabel}</Text>
          <Text style={styles.armButtonHint}>{view.armHint}</Text>
        </TouchableOpacity>
      )}

      {view.cancellationMessage ? (
        <Text style={styles.cancelReason}>{view.cancellationMessage}</Text>
      ) : null}

      <View style={styles.bestRow}>
        {DRAG_MODE_ORDER.map(mode => (
          <View key={mode} style={styles.bestTile}>
            <Text style={styles.bestLabel}>MELHOR {MODE_LABELS[mode]}</Text>
            <Text style={styles.bestValue}>{view.bestTimes[mode]}</Text>
          </View>
        ))}
      </View>

      {view.lastResult ? (
        <View style={styles.resultCard}>
          <Text style={styles.sectionTitle}>Última passagem</Text>
          <MetricRow label="Modo" value={view.lastResult.modeLabel} />
          <MetricRow label="Tempo" value={view.lastResult.timeLabel} />
          <MetricRow
            label="Reação (aproximada)"
            value={view.lastResult.reactionLabel}
          />
          <MetricRow label="0–30" value={view.lastResult.s0to30Label} />
          <MetricRow label="0–60" value={view.lastResult.s0to60Label} />
          <MetricRow label="Velocidade máx." value={view.lastResult.maxSpeedLabel} />
          <MetricRow label="RPM máx." value={view.lastResult.maxRpmLabel} />
          <MetricRow label="Temperatura" value={view.lastResult.engineTempLabel} />
          <MetricRow label="Mapa ativo" value={view.lastResult.activeMapLabel} />
          <MetricRow label="Precisão GPS" value={view.lastResult.gpsAccuracyLabel} />
          <Text style={styles.note}>{view.lastResult.limitationText}</Text>
          {view.lastResult.modeLabel === MODE_LABELS.reaction ? (
            <Text style={styles.disclaimer}>{view.reactionDisclaimer}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.historySection}>
        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>Histórico</Text>
          {view.history.length > 0 ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={view.actions.clearHistory}>
              <Text style={styles.deleteText}>Limpar histórico</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {view.history.length === 0 ? (
          <Text style={styles.empty}>Nenhuma passagem válida registrada.</Text>
        ) : (
          view.history.map(pass => (
            <PassRow
              key={pass.id}
              pass={pass}
              onDelete={view.actions.deletePass}
            />
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  overline: {
    ...typography.overline,
    color: colors.primary,
  },
  title: {
    ...typography.title,
  },
  note: {
    ...typography.caption,
  },
  disclaimer: {
    ...typography.caption,
    color: colors.warning,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  modeChip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  modeChipText: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: '700',
  },
  modeChipTextActive: {
    color: colors.text,
  },
  signalBox: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  signalHeadline: {
    ...typography.metric,
    fontSize: 42,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  signalSubline: {
    ...typography.caption,
    textAlign: 'center',
  },
  liveRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  liveLabel: {
    ...typography.overline,
    fontSize: 9,
  },
  liveValue: {
    ...typography.caption,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  armButton: {
    minHeight: 104,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    padding: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },
  armButtonDisabled: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  armButtonText: {
    ...typography.title,
    color: colors.onPrimary,
    fontSize: 22,
  },
  armButtonHint: {
    ...typography.caption,
    color: colors.text,
    textAlign: 'center',
  },
  cancelButton: {
    minHeight: 64,
    borderRadius: radius.md,
    backgroundColor: colors.dangerMuted,
    borderWidth: 1,
    borderColor: colors.danger,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: {
    ...typography.caption,
    color: colors.danger,
    fontWeight: '700',
  },
  cancelReason: {
    ...typography.caption,
    color: colors.warning,
  },
  deleteText: {
    ...typography.caption,
    color: colors.danger,
    fontWeight: '700',
  },
  bestRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  bestTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 2,
  },
  bestLabel: {
    ...typography.overline,
    fontSize: 8,
    letterSpacing: 1,
  },
  bestValue: {
    ...typography.subtitle,
    fontVariant: ['tabular-nums'],
  },
  resultCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  sectionTitle: {
    ...typography.subtitle,
    marginBottom: spacing.xs,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  metricLabel: {
    ...typography.caption,
  },
  metricValue: {
    ...typography.caption,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  historySection: {
    gap: spacing.sm,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  empty: {
    ...typography.caption,
    color: colors.muted,
  },
  passRow: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  passHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  passHeaderText: {
    flex: 1,
    gap: 2,
  },
  passMode: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '700',
  },
  bestBadge: {
    color: colors.success,
    fontSize: 9,
    fontWeight: '800',
  },
  passDate: {
    ...typography.caption,
    fontSize: 10,
  },
  passTime: {
    ...typography.subtitle,
    fontVariant: ['tabular-nums'],
  },
  passDetail: {
    ...typography.caption,
    fontSize: 11,
  },
  deleteButton: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
  },
});
