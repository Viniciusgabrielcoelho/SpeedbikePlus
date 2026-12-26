import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Input } from '../../components';
import type { GarageMotorcycle } from '../../store/useGarageStore';
import { colors, spacing, typography } from '../../theme';
import { isKnownHondaModel, OTHER_MODEL } from './hondaModels';
import { ModelPicker } from './ModelPicker';

export interface MotorcycleFormValues {
  nickname: string;
  model: string;
  year?: number;
  plate?: string;
}

interface MotorcycleFormProps {
  initial?: GarageMotorcycle | null;
  onSubmit: (values: MotorcycleFormValues) => void;
  onCancel: () => void;
}

export function MotorcycleForm({
  initial,
  onSubmit,
  onCancel,
}: MotorcycleFormProps) {
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [modelChoice, setModelChoice] = useState(
    initial
      ? isKnownHondaModel(initial.model)
        ? initial.model
        : OTHER_MODEL
      : '',
  );
  const [customModel, setCustomModel] = useState(
    initial && !isKnownHondaModel(initial.model) ? initial.model : '',
  );
  const [year, setYear] = useState(initial?.year ? String(initial.year) : '');
  const [plate, setPlate] = useState(initial?.plate ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const model = modelChoice === OTHER_MODEL ? customModel.trim() : modelChoice;
    if (!nickname.trim()) {
      setError('Dê um apelido para a sua moto.');
      return;
    }
    if (!model) {
      setError('Escolha o modelo da sua moto.');
      return;
    }

    const digitsYear = year.replace(/\D/g, '');
    const parsedYear = digitsYear ? Number(digitsYear) : undefined;
    if (
      parsedYear !== undefined &&
      (parsedYear < 1950 || parsedYear > new Date().getFullYear() + 1)
    ) {
      setError('Informe um ano válido (ex.: 2024).');
      return;
    }

    setError(null);
    onSubmit({
      nickname: nickname.trim(),
      model,
      year: parsedYear,
      plate: plate.trim() || undefined,
    });
  };

  return (
    <View style={styles.form}>
      <Input
        label="Apelido da moto"
        value={nickname}
        onChangeText={setNickname}
        placeholder="Ex.: Minha CG do dia a dia"
        autoCapitalize="sentences"
        maxLength={40}
      />

      <ModelPicker value={modelChoice} onChange={setModelChoice} />

      {modelChoice === OTHER_MODEL ? (
        <Input
          label="Qual o modelo?"
          value={customModel}
          onChangeText={setCustomModel}
          placeholder="Ex.: Honda City 160"
          autoCapitalize="characters"
          maxLength={40}
        />
      ) : null}

      <View style={styles.row}>
        <Input
          label="Ano (opcional)"
          value={year}
          onChangeText={setYear}
          placeholder="Ex.: 2024"
          keyboardType="number-pad"
          maxLength={4}
          style={styles.rowInput}
        />
        <Input
          label="Placa (opcional)"
          value={plate}
          onChangeText={setPlate}
          placeholder="Ex.: ABC1D23"
          autoCapitalize="characters"
          maxLength={8}
          style={styles.rowInput}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.actions}>
        <Button
          label="Cancelar"
          variant="ghost"
          onPress={onCancel}
          style={styles.action}
        />
        <Button label="Salvar moto" onPress={submit} style={styles.action} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  rowInput: {
    flex: 1,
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
});
