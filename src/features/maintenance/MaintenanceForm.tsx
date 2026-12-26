import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button, Input } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import {
  addMonths,
  formatIsoDate,
  formatOdometer,
  MAINTENANCE_TYPES,
  maintenanceType,
  maskDateInput,
  parseBrDate,
  todayIsoDate,
} from './maintenanceMeta';
import type { MaintenanceTypeId, NewMaintenanceInput } from './types';

interface MaintenanceFormProps {
  motorcycleId: string;
  motorcycleName: string;
  currentOdometer: number;
  onSubmit: (input: NewMaintenanceInput) => void;
  onCancel: () => void;
}

export function MaintenanceForm({
  motorcycleId,
  motorcycleName,
  currentOdometer,
  onSubmit,
  onCancel,
}: MaintenanceFormProps) {
  const [type, setType] = useState<MaintenanceTypeId>('oil');
  const [date, setDate] = useState(formatIsoDate(todayIsoDate()));
  const [odometer, setOdometer] = useState(
    currentOdometer > 0 ? String(currentOdometer) : '',
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const meta = maintenanceType(type);
  const isoDate = parseBrDate(date);
  const odometerValue = Number(odometer.replace(/\D/g, ''));
  const preview =
    isoDate && odometer.trim()
      ? {
          date: addMonths(isoDate, meta.intervalMonths),
          km: odometerValue + meta.intervalKm,
        }
      : null;

  const submit = () => {
    const parsedDate = parseBrDate(date);
    if (!parsedDate) {
      setError('Informe uma data válida (dd/mm/aaaa).');
      return;
    }
    if (parsedDate > todayIsoDate()) {
      setError('A data da manutenção não pode ser futura.');
      return;
    }
    if (!odometer.trim()) {
      setError('Informe o odômetro da moto em km.');
      return;
    }
    const km = Number(odometer.replace(/\D/g, ''));
    if (!Number.isFinite(km)) {
      setError('Odômetro inválido.');
      return;
    }

    setError(null);
    onSubmit({
      motorcycleId,
      type,
      date: parsedDate,
      odometer: km,
      note: note.trim() || undefined,
    });
  };

  return (
    <View style={styles.form}>
      <Text style={styles.context}>Moto: {motorcycleName}</Text>

      <Text style={styles.label}>Tipo de manutenção</Text>
      <View style={styles.chips}>
        {MAINTENANCE_TYPES.map(item => {
          const active = item.id === type;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setType(item.id)}
              style={({ pressed }) => [
                styles.chip,
                active && styles.chipActive,
                pressed && styles.pressed,
              ]}>
              <MaterialCommunityIcons
                name={item.icon}
                size={16}
                color={active ? colors.primary : colors.muted}
              />
              <Text
                style={[styles.chipLabel, active && styles.chipLabelActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Input
        label="Data"
        value={date}
        onChangeText={value => setDate(maskDateInput(value))}
        placeholder="dd/mm/aaaa"
        keyboardType="number-pad"
        maxLength={10}
      />

      <Input
        label="Odômetro (km)"
        value={odometer}
        onChangeText={setOdometer}
        placeholder="Ex.: 12500"
        keyboardType="number-pad"
        maxLength={7}
      />

      <Input
        label="Nota (opcional)"
        value={note}
        onChangeText={setNote}
        placeholder="Ex.: óleo 10W30 trocado na oficina"
        multiline
        maxLength={140}
        style={styles.noteInput}
      />

      {preview ? (
        <View style={styles.preview}>
          <MaterialCommunityIcons
            name="calendar-clock"
            size={18}
            color={colors.primary}
          />
          <Text style={styles.previewText}>
            Próxima {meta.shortLabel}: {formatIsoDate(preview.date)} •{' '}
            {formatOdometer(preview.km)} km
          </Text>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.actions}>
        <Button
          label="Cancelar"
          variant="ghost"
          onPress={onCancel}
          style={styles.action}
        />
        <Button
          label="Registrar"
          onPress={submit}
          style={styles.action}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.md,
  },
  context: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  label: {
    ...typography.caption,
    color: colors.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  chipLabel: {
    ...typography.caption,
    color: colors.muted,
  },
  chipLabelActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  noteInput: {
    minHeight: 80,
    paddingTop: spacing.md,
    textAlignVertical: 'top',
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
  },
  previewText: {
    ...typography.caption,
    color: colors.primary,
    flex: 1,
    lineHeight: 17,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  action: {
    flex: 1,
  },
  pressed: {
    opacity: 0.75,
  },
});
