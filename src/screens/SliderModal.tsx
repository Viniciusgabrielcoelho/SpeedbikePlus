import Slider from '@react-native-community/slider';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button, Card, Input, ModalSheet, Screen } from '../components';
import type { RootStackParamList } from '../navigation/types';
import { useSettingsStore } from '../store/useSettingsStore';
import { colors, spacing, typography } from '../theme';
import { screenStyles } from './styles';

type Props = NativeStackScreenProps<RootStackParamList, 'SliderModal'>;

const SCALE_MARKS = 5;

function decimalsOf(value: number): number {
  const text = String(value);
  if (!text.includes('.')) {
    return 0;
  }
  return text.split('.')[1]?.length ?? 0;
}

function formatNumber(value: number, precision: number): string {
  return value.toFixed(precision).replace('.', ',');
}

function parseNumber(text: string): number | null {
  const normalized = text.replace(',', '.').trim();
  if (!normalized) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function roundToStep(value: number, step: number, min: number): number {
  const steps = Math.round((value - min) / step);
  return Number((min + steps * step).toFixed(6));
}

export interface ValueSliderModalProps {
  visible: boolean;
  title?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onConfirm: (value: number) => void;
  onCancel: () => void;
}

/**
 * Modal genérico de ajuste numérico: slider + input com validação de faixa.
 * Reutilizável por qualquer tela que precise escolher um valor.
 */
export function ValueSliderModal({
  visible,
  title,
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onConfirm,
  onCancel,
}: ValueSliderModalProps) {
  const precision = Math.max(
    decimalsOf(step),
    decimalsOf(min),
    decimalsOf(max),
  );
  const [draft, setDraft] = useState(value);
  const [text, setText] = useState(formatNumber(value, precision));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setDraft(value);
      setText(formatNumber(value, precision));
      setError(null);
    }
  }, [visible, value, precision]);

  const confirm = () => {
    const parsed = parseNumber(text);
    if (parsed === null) {
      setError('Digite um número válido.');
      return;
    }
    if (parsed < min || parsed > max) {
      setError(
        `O valor deve ficar entre ${formatNumber(
          min,
          precision,
        )} e ${formatNumber(max, precision)}.`,
      );
      return;
    }
    onConfirm(roundToStep(parsed, step, min));
  };

  const scale = Array.from(
    { length: SCALE_MARKS },
    (_, index) => min + ((max - min) * index) / (SCALE_MARKS - 1),
  );

  return (
    <ModalSheet
      visible={visible}
      onClose={onCancel}
      title={title ?? 'Ajuste de valor'}>
      <View style={styles.readout}>
        <View style={styles.valueHeader}>
          <Text style={styles.value}>
            {formatNumber(draft, precision)}
            {unit ? <Text style={styles.unit}> {unit}</Text> : null}
          </Text>
          <View style={styles.rangeBlock}>
            <Text style={styles.rangeLabel}>Faixa</Text>
            <Text style={styles.range}>
              {formatNumber(min, precision)} – {formatNumber(max, precision)}
              {unit ? ` ${unit}` : ''}
            </Text>
          </View>
        </View>

        <Slider
          value={draft}
          minimumValue={min}
          maximumValue={max}
          step={step}
          minimumTrackTintColor={colors.primary}
          maximumTrackTintColor={colors.border}
          thumbTintColor={colors.primary}
          onValueChange={next => {
            setDraft(next);
            setText(formatNumber(next, precision));
            setError(null);
          }}
        />

        <View style={styles.scale}>
          {scale.map((mark, index) => (
            <Text key={`${index}-${mark}`} style={styles.scaleMark}>
              {formatNumber(mark, precision)}
            </Text>
          ))}
        </View>
      </View>

      <Input
        label={`${label} (${formatNumber(min, precision)} a ${formatNumber(
          max,
          precision,
        )}${unit ? ` ${unit}` : ''})`}
        value={text}
        onChangeText={raw => {
          setText(raw);
          setError(null);
          const parsed = parseNumber(raw);
          if (parsed !== null && parsed >= min && parsed <= max) {
            setDraft(parsed);
          }
        }}
        keyboardType="numeric"
        error={error ?? undefined}
      />

      <View style={styles.actions}>
        <Button
          label="Cancelar"
          variant="secondary"
          onPress={onCancel}
          style={styles.action}
        />
        <Button label="Confirmar" onPress={confirm} style={styles.action} />
      </View>
    </ModalSheet>
  );
}

export function SliderModal({ navigation }: Props) {
  const settings = useSettingsStore(state => state.settings);
  const updateSettings = useSettingsStore(state => state.updateSettings);
  const [modalVisible, setModalVisible] = useState(false);

  return (
    <Screen scroll edges={['bottom']}>
      <View style={styles.pageHeader}>
        <Text style={styles.overline}>Ajuste preciso</Text>
        <Text style={screenStyles.title}>Ajuste fino</Text>
        <Text style={screenStyles.subtitle}>
          Um controle deslizante reutilizável com slider e entrada numérica.
        </Text>
      </View>

      <Card title="Troca de marcha" subtitle="Limite de RPM para o aviso.">
        <View style={styles.currentReadout}>
          <View>
            <Text style={styles.currentLabel}>RPM de troca</Text>
            <Text style={styles.currentValue}>
              {settings.gearShiftRpm}
              <Text style={styles.currentUnit}> RPM</Text>
            </Text>
          </View>
          <MaterialCommunityIcons
            name="speedometer"
            size={30}
            color={colors.primary}
          />
        </View>
        <Text style={screenStyles.muted}>
          O RPM de troca é limitado pelo RPM máximo configurado (
          {settings.rpmMax} RPM).
        </Text>
        <Button
          label="Ajustar RPM de troca"
          onPress={() => setModalVisible(true)}
        />
      </Card>

      <Button
        label="Voltar"
        variant="ghost"
        onPress={() => navigation.goBack()}
      />

      <ValueSliderModal
        visible={modalVisible}
        title="Troca de marcha"
        label="RPM de troca"
        value={settings.gearShiftRpm}
        min={3000}
        max={settings.rpmMax}
        step={100}
        unit="RPM"
        onCancel={() => setModalVisible(false)}
        onConfirm={value => {
          updateSettings({ gearShiftRpm: value });
          setModalVisible(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    gap: spacing.xs,
  },
  overline: {
    ...typography.overline,
    fontSize: 10,
    color: colors.primary,
  },
  currentReadout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  currentLabel: {
    ...typography.overline,
    fontSize: 9,
  },
  currentValue: {
    ...typography.metric,
    fontSize: 26,
    color: colors.primary,
  },
  currentUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  readout: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  valueHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  value: {
    ...typography.metric,
    fontSize: 26,
    color: colors.primary,
  },
  unit: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  rangeBlock: {
    alignItems: 'flex-end',
    gap: 1,
  },
  rangeLabel: {
    ...typography.overline,
    fontSize: 8,
  },
  range: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
  },
  scale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -spacing.xs,
  },
  scaleMark: {
    ...typography.caption,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
