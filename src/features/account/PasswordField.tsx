import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextInputProps,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Input } from '../../components';
import { colors, spacing, typography } from '../../theme';
import { MIN_PASSWORD_LENGTH } from './validation';

interface PasswordFieldProps extends TextInputProps {
  label?: string;
  error?: string;
}

/** Campo de senha com botão de mostrar/ocultar. */
export function PasswordField({
  label = 'Senha',
  error,
  style,
  placeholder = `Mínimo de ${MIN_PASSWORD_LENGTH} caracteres`,
  ...rest
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View>
        <Input
          error={error}
          placeholder={placeholder}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, style]}
          {...rest}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Ocultar senha' : 'Mostrar senha'}
          hitSlop={12}
          onPress={() => setVisible(current => !current)}
          style={styles.toggle}>
          <MaterialCommunityIcons
            name={visible ? 'eye-off-outline' : 'eye-outline'}
            size={22}
            color={colors.muted}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    ...typography.caption,
    color: colors.text,
  },
  input: {
    paddingRight: 48,
  },
  toggle: {
    position: 'absolute',
    right: 14,
    top: 13,
  },
});
