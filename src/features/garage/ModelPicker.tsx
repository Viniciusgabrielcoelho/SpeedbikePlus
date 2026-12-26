import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, radius, spacing, typography } from '../../theme';
import { HONDA_MODEL_FAMILIES, OTHER_MODEL } from './hondaModels';

interface ModelPickerProps {
  value: string;
  onChange: (value: string) => void;
}

interface ModelRowProps {
  model: string;
  selected: boolean;
  onPress: (model: string) => void;
}

function ModelRow({ model, selected, onPress }: ModelRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => onPress(model)}
      style={({ pressed }) => [
        styles.modelRow,
        selected && styles.modelRowSelected,
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.modelLabel, selected && styles.modelLabelSelected]}>
        {model}
      </Text>
      {selected ? (
        <MaterialCommunityIcons name="check" size={18} color={colors.primary} />
      ) : null}
    </Pressable>
  );
}

/** Campo com lista de modelos Honda; "Outra" libera o campo livre no formulário. */
export function ModelPicker({ value, onChange }: ModelPickerProps) {
  const [open, setOpen] = useState(false);

  const select = (model: string) => {
    onChange(model);
    setOpen(false);
  };

  return (
    <View style={styles.wrapper}>
      <Text style={styles.question}>Qual é o modelo da sua moto?</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Selecionar modelo da moto"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(current => !current)}
        style={({ pressed }) => [styles.field, pressed && styles.pressed]}>
        <Text style={[styles.fieldText, !value && styles.placeholder]}>
          {value || 'Selecione o modelo'}
        </Text>
        <MaterialCommunityIcons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={22}
          color={colors.muted}
        />
      </Pressable>

      {open ? (
        <View style={styles.listBox}>
          <ScrollView
            style={styles.list}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {HONDA_MODEL_FAMILIES.map(family => (
              <View key={family.family} style={styles.family}>
                <Text style={styles.familyLabel}>{family.family}</Text>
                {family.models.map(model => (
                  <ModelRow
                    key={model}
                    model={model}
                    selected={value === model}
                    onPress={select}
                  />
                ))}
              </View>
            ))}
            <View style={styles.family}>
              <Text style={styles.familyLabel}>Outro modelo</Text>
              <ModelRow
                model={OTHER_MODEL}
                selected={value === OTHER_MODEL}
                onPress={select}
              />
            </View>
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  question: {
    ...typography.caption,
    color: colors.text,
  },
  field: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  fieldText: {
    ...typography.body,
    flex: 1,
  },
  placeholder: {
    color: colors.muted,
  },
  listBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  list: {
    maxHeight: 240,
  },
  family: {
    paddingVertical: spacing.xs,
  },
  familyLabel: {
    ...typography.caption,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  modelRow: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  modelRowSelected: {
    backgroundColor: colors.primaryMuted,
  },
  modelLabel: {
    ...typography.body,
    flex: 1,
  },
  modelLabelSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
