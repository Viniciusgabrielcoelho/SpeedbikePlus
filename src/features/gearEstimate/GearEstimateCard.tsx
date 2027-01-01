/**
 * Componente autonomo de UI de Marcha Estimada (sem imports de navegacao).
 * Apenas exibe estimativa, luz de troca e maximas, e gerencia calibracao;
 * nenhuma acao envia comando ao modulo BLE.
 */

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Input } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import { formatOrUnknown, UNKNOWN_VALUE } from '../telemetry/contract';
import { formatConfidence } from './evaluator';
import {
  defaultGearEstimateStore,
  formatMaxSpeedTime,
  type GearEstimateStore,
  type StoreActionResult,
} from './store';
import { useGearEstimate } from './useGearEstimate';

export interface GearEstimateCardProps {
  /** Identificador configuravel do modulo/moto para persistencia isolada. */
  moduleId?: string;
  /** Injecao opcional para testes; em producao usa o store padrao. */
  store?: GearEstimateStore;
}

const GEAR_COUNT_OPTIONS = [4, 5, 6];

export function GearEstimateCard({
  moduleId = 'default',
  store = defaultGearEstimateStore,
}: GearEstimateCardProps) {
  const { view, actions } = useGearEstimate(moduleId, store);
  const [selectedGear, setSelectedGear] = useState(1);
  const [defaultShiftText, setDefaultShiftText] = useState('');
  const [gearShiftText, setGearShiftText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const gears = useMemo(
    () => Array.from({ length: view.gearCount }, (_, i) => i + 1),
    [view.gearCount],
  );
  const safeSelectedGear = Math.min(selectedGear, view.gearCount);
  const maxSpeedRows = useMemo(
    () =>
      Object.values(view.maxSpeedByGear).sort((a, b) => a.gear - b.gear),
    [view.maxSpeedByGear],
  );
  const ratioRows = useMemo(
    () => [...view.ratios].sort((a, b) => a.gear - b.gear),
    [view.ratios],
  );

  const showResult = (result: StoreActionResult, successText: string) => {
    setMessage(result.ok ? successText : (result.reason ?? 'Acao nao concluida.'));
  };

  const confidenceTone =
    view.confidence === 'high'
      ? 'success'
      : view.confidence === 'low'
        ? 'warning'
        : 'neutral';
  const shiftTone = view.shiftLight?.active ? 'danger' : 'success';

  return (
    <Card
      title="Marcha estimada"
      subtitle={`Modulo: ${view.moduleId} · estimativa por ratio RPM/GPS`}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <View style={styles.gearWrap}>
            <Text style={styles.overline}>MARCHA</Text>
            <Text style={styles.gearNumber} accessibilityRole="text">
              {view.gearDisplay}
            </Text>
          </View>
          <View style={styles.heroRight}>
            <Badge
              label={`Confianca: ${formatConfidence(view.confidence)}`}
              tone={confidenceTone}
            />
            {view.shiftLight ? (
              <Badge
                label={
                  view.shiftLight.active
                    ? `SHIFT LIGHT · ${formatOrUnknown(view.shiftLight.limitRpm)} RPM`
                    : `Troca em ${formatOrUnknown(view.shiftLight.limitRpm)} RPM`
                }
                tone={shiftTone}
              />
            ) : (
              <Text style={styles.muted}>
                Shift light so com marcha conhecida e confianca alta.
              </Text>
            )}
            <Text style={styles.muted}>Aviso visual apenas; nada e enviado ao modulo.</Text>
          </View>
        </View>

        {view.rejectionReason ? (
          <Text style={styles.reason}>{view.rejectionReason}</Text>
        ) : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>VELOCIDADE MAXIMA POR MARCHA</Text>
          {maxSpeedRows.length === 0 ? (
            <Text style={styles.muted}>
              {UNKNOWN_VALUE} · registra so com confianca alta e GPS valido.
            </Text>
          ) : (
            maxSpeedRows.map(row => (
              <View key={row.gear} style={styles.row}>
                <Text style={styles.rowGear}>{row.gear}a</Text>
                <Text style={styles.rowValue}>
                  {formatOrUnknown(row.speedKmh, 1)} km/h
                </Text>
                <Text style={styles.rowDate}>{formatMaxSpeedTime(row.recordedAtMs)}</Text>
              </View>
            ))
          )}
          <Button
            label="Zerar maximas"
            variant="ghost"
            onPress={() => {
              actions.clearMaxSpeeds().then(() => setMessage('Maximas zeradas.'));
            }}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>CALIBRACAO MANUAL</Text>
          <Text style={styles.muted}>
            Capturar com velocidade &gt; 20 km/h, RPM &gt; 2.000, GPS &le; 15 m e leitura
            estavel por ~1 s. Ratios devem cair da 1a para a ultima marcha.
          </Text>
          <View style={styles.chipRow}>
            {GEAR_COUNT_OPTIONS.map(count => (
              <Chip
                key={count}
                label={`${count} marchas`}
                selected={view.gearCount === count}
                onPress={() => {
                  actions.changeGearCount(count).then(result => {
                    showResult(result, `Numero de marchas: ${count}.`);
                  });
                }}
              />
            ))}
          </View>
          <View style={styles.chipRow}>
            {gears.map(gear => (
              <Chip
                key={gear}
                label={`${gear}a`}
                selected={safeSelectedGear === gear}
                onPress={() => setSelectedGear(gear)}
              />
            ))}
          </View>
          <Button
            label={`Capturar ${safeSelectedGear}a marcha`}
            variant="secondary"
            onPress={() => {
              actions
                .captureManualGear(safeSelectedGear)
                .then(result =>
                  showResult(result, `${safeSelectedGear}a marcha calibrada manualmente.`),
                );
            }}
          />
          {ratioRows.length === 0 ? (
            <Text style={styles.muted}>{UNKNOWN_VALUE} · nenhuma marcha calibrada.</Text>
          ) : (
            ratioRows.map(entry => (
              <View key={entry.gear} style={styles.row}>
                <Text style={styles.rowGear}>{entry.gear}a</Text>
                <Text style={styles.rowValue}>{entry.ratio.toFixed(1)} rpm/km/h</Text>
                <Text style={styles.rowDate}>
                  {entry.source === 'manual' ? 'Manual' : 'Aprendido'}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>SUGESTAO POR APRENDIZADO</Text>
          <Text style={styles.muted}>
            Amostras estaveis: {view.learningSampleCount}. Nunca substitui calibracao
            manual sem confirmacao.
          </Text>
          {view.suggestedRatios.length === 0 ? (
            <Text style={styles.muted}>
              {UNKNOWN_VALUE} · colete mais marchas estaveis para sugerir ratios.
            </Text>
          ) : (
            <>
              {view.suggestedRatios.map(entry => (
                <View key={entry.gear} style={styles.row}>
                  <Text style={styles.rowGear}>{entry.gear}a</Text>
                  <Text style={styles.rowValue}>{entry.ratio.toFixed(1)} rpm/km/h</Text>
                  <Text style={styles.rowDate}>Sugestao</Text>
                </View>
              ))}
              <Button
                label="Aceitar sugestao nas marchas nao calibradas"
                variant="secondary"
                onPress={() => {
                  actions.confirmSuggestions().then(result =>
                    showResult(result, 'Sugestao aplicada.'),
                  );
                }}
              />
            </>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>LIMITE DE TROCA (RPM)</Text>
          <Input
            label={`Padrao de reserva (atual ${formatOrUnknown(view.defaultShiftRpm)})`}
            keyboardType="number-pad"
            value={defaultShiftText}
            onChangeText={setDefaultShiftText}
            placeholder="9000"
          />
          <Button
            label="Aplicar limite padrao"
            variant="ghost"
            onPress={() => {
              const rpm = Number(defaultShiftText);
              actions.setDefaultShiftRpm(rpm).then(result =>
                showResult(result, `Limite padrao: ${rpm} RPM.`),
              );
            }}
          />
          <Input
            label={`Marcha ${safeSelectedGear}a (padrao ${formatOrUnknown(
              view.shiftRpmByGear[safeSelectedGear] ?? view.defaultShiftRpm,
            )})`}
            keyboardType="number-pad"
            value={gearShiftText}
            onChangeText={setGearShiftText}
            placeholder="9000"
          />
          <Button
            label={`Aplicar limite da ${safeSelectedGear}a`}
            variant="ghost"
            onPress={() => {
              const rpm = Number(gearShiftText);
              actions.setShiftLimit(safeSelectedGear, rpm).then(result =>
                showResult(result, `Limite da ${safeSelectedGear}a: ${rpm} RPM.`),
              );
            }}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>APAGAR E REAPRENDER</Text>
          {confirmingReset ? (
            <View style={styles.confirmRow}>
              <Button
                label="Confirmar apagar tudo deste modulo"
                variant="danger"
                onPress={() => {
                  actions.clearAndRelearn().then(() => {
                    setConfirmingReset(false);
                    setMessage('Calibracao, aprendizado e maximas apagados.');
                  });
                }}
              />
              <Button
                label="Cancelar"
                variant="ghost"
                onPress={() => setConfirmingReset(false)}
              />
            </View>
          ) : (
            <Button
              label="Apagar e reaprender"
              variant="ghost"
              onPress={() => setConfirmingReset(true)}
            />
          )}
        </View>
      </ScrollView>
    </Card>
  );
}

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: {
    maxHeight: 620,
  },
  content: {
    gap: spacing.lg,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  gearWrap: {
    alignItems: 'center',
    minWidth: 96,
  },
  gearNumber: {
    ...typography.metric,
    fontSize: 64,
    lineHeight: 70,
  },
  heroRight: {
    flex: 1,
    gap: spacing.sm,
  },
  overline: {
    ...typography.overline,
  },
  muted: {
    ...typography.caption,
  },
  reason: {
    ...typography.caption,
    color: colors.warning,
  },
  message: {
    ...typography.caption,
    color: colors.success,
  },
  section: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  sectionTitle: {
    ...typography.overline,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  rowGear: {
    ...typography.body,
    fontWeight: '800',
    minWidth: 34,
  },
  rowValue: {
    ...typography.body,
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  rowDate: {
    ...typography.caption,
    fontSize: 10,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  chipText: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: '700',
  },
  chipTextSelected: {
    color: colors.primary,
  },
  confirmRow: {
    gap: spacing.sm,
  },
});
