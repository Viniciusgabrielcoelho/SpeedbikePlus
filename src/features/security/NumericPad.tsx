import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, radius, spacing, typography } from '../../theme';

interface NumericPadProps {
  value: string;
  onChange: (value: string) => void;
  /** Chamado quando o valor atinge o tamanho máximo. */
  onComplete?: (value: string) => void;
  maxLength?: number;
  disabled?: boolean;
  error?: boolean;
}

const ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'back'],
];

export function NumericPad({
  value,
  onChange,
  onComplete,
  maxLength = 6,
  disabled = false,
  error = false,
}: NumericPadProps) {
  const press = (key: string) => {
    if (disabled) {
      return;
    }
    if (key === 'back') {
      onChange(value.slice(0, -1));
      return;
    }
    if (!/^\d$/.test(key) || value.length >= maxLength) {
      return;
    }
    const next = value + key;
    onChange(next);
    if (next.length === maxLength) {
      onComplete?.(next);
    }
  };

  return (
    <View style={styles.wrapper}>
      <View
        accessible
        accessibilityLabel={`${value.length} de ${maxLength} dígitos digitados`}
        style={styles.dots}>
        {Array.from({ length: maxLength }, (_, index) => {
          const filled = index < value.length;
          return (
            <View
              key={index}
              style={[
                styles.dot,
                filled && styles.dotFilled,
                error && styles.dotError,
                error && filled && styles.dotErrorFilled,
                disabled && styles.dotDisabled,
              ]}
            />
          );
        })}
      </View>

      <View style={styles.pad}>
        {ROWS.map((row, rowIndex) => (
          <View key={`row-${rowIndex}`} style={styles.row}>
            {row.map((key, keyIndex) =>
              key === '' ? (
                <View key={`empty-${keyIndex}`} style={styles.key} />
              ) : (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={
                    key === 'back' ? 'Apagar último dígito' : `Dígito ${key}`
                  }
                  disabled={disabled}
                  onPress={() => press(key)}
                  style={({ pressed }) => [
                    styles.key,
                    pressed && styles.keyPressed,
                    disabled && styles.keyDisabled,
                  ]}>
                  {key === 'back' ? (
                    <MaterialCommunityIcons
                      name="backspace-outline"
                      size={24}
                      color={disabled ? colors.border : colors.muted}
                    />
                  ) : (
                    <Text
                      style={[styles.keyLabel, disabled && styles.keyLabelDisabled]}>
                      {key}
                    </Text>
                  )}
                </Pressable>
              ),
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.lg,
    alignItems: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.muted,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  dotError: {
    borderColor: colors.danger,
  },
  dotErrorFilled: {
    backgroundColor: colors.danger,
  },
  dotDisabled: {
    borderColor: colors.border,
  },
  pad: {
    alignSelf: 'stretch',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  key: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  keyPressed: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  keyDisabled: {
    opacity: 0.45,
  },
  keyLabel: {
    ...typography.subtitle,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  keyLabelDisabled: {
    color: colors.border,
  },
});
