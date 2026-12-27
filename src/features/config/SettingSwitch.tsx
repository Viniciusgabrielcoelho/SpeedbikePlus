import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme';

interface SettingSwitchProps {
  label: string;
  description?: string;
  value: boolean;
  disabled?: boolean;
  /** Colore a descrição como aviso (ex.: conflito entre funções). */
  warning?: boolean;
  onValueChange: (value: boolean) => void;
}

/**
 * Linha de ajuste booleano: medidor vertical à esquerda, rótulo com descrição
 * e switch nativo. O medidor acende em vermelho quando a função está ativa.
 */
export function SettingSwitch({
  label,
  description,
  value,
  disabled = false,
  warning = false,
  onValueChange,
}: SettingSwitchProps) {
  return (
    <View style={[styles.row, disabled && styles.rowDisabled]}>
      <View
        style={[
          styles.gauge,
          value && !disabled && styles.gaugeOn,
          warning && value && styles.gaugeWarning,
        ]}
      />
      <View style={styles.text}>
        <Text style={[styles.label, disabled && styles.disabledText]}>
          {label}
        </Text>
        {description ? (
          <Text
            style={[
              styles.description,
              warning && styles.warningText,
              disabled && styles.disabledText,
            ]}>
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: colors.surfaceRaised, true: colors.primaryDim }}
        thumbColor={value ? colors.primary : colors.muted}
        ios_backgroundColor={colors.surfaceRaised}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowDisabled: {
    opacity: 0.85,
  },
  gauge: {
    width: 3,
    alignSelf: 'stretch',
    minHeight: 34,
    borderRadius: 999,
    backgroundColor: colors.border,
  },
  gaugeOn: {
    backgroundColor: colors.primary,
  },
  gaugeWarning: {
    backgroundColor: colors.warning,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...typography.body,
    fontWeight: '600',
  },
  description: {
    ...typography.caption,
    lineHeight: 16,
  },
  warningText: {
    color: colors.warning,
  },
  disabledText: {
    color: colors.muted,
  },
});
