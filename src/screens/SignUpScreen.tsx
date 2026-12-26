import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button, Card, Input, Screen } from '../components';
import {
  PasswordField,
  validateEmail,
  validateName,
  validatePassword,
  validatePasswordConfirmation,
} from '../features/account';
import type { RootStackParamList } from '../navigation/types';
import { useAuthStore } from '../store/useAuthStore';
import { colors, radius, spacing, typography } from '../theme';
import { screenStyles } from './styles';

type Props = NativeStackScreenProps<RootStackParamList, 'SignUp'>;

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmation?: string;
  form?: string;
}

export function SignUpScreen({ navigation }: Props) {
  const signUp = useAuthStore(state => state.signUp);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  const clearError = (key: keyof FieldErrors) =>
    setErrors(current => ({ ...current, [key]: undefined }));

  const submit = async () => {
    if (loading) {
      return;
    }
    const nextErrors: FieldErrors = {
      name: validateName(name) ?? undefined,
      email: validateEmail(email) ?? undefined,
      password: validatePassword(password) ?? undefined,
      confirmation:
        validatePasswordConfirmation(password, confirmation) ?? undefined,
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      return;
    }
    setLoading(true);
    try {
      await signUp(name, email, password);
    } catch (cause) {
      setErrors({
        form:
          cause instanceof Error
            ? cause.message
            : 'Não foi possível criar a conta.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          hitSlop={12}
          onPress={() => navigation.goBack()}
          style={styles.backButton}>
          <MaterialCommunityIcons
            name="chevron-left"
            size={26}
            color={colors.text}
          />
        </Pressable>
        <Text style={styles.topTitle}>Criar conta</Text>
        <View style={styles.topSpacer} />
      </View>

      <View style={styles.intro}>
        <Text style={styles.overline}>Primeiro acesso</Text>
        <Text style={screenStyles.title}>Bem-vindo ao Speedbike+</Text>
        <Text style={screenStyles.subtitle}>
          Leva menos de um minuto. Sua conta fica neste aparelho.
        </Text>
      </View>

      <Card>
        <View style={styles.formHeader}>
          <Text style={styles.formLabel}>Identificação do piloto</Text>
          <View style={styles.formRule} />
        </View>
        <Input
          label="Nome"
          value={name}
          onChangeText={value => {
            setName(value);
            if (errors.name) {
              clearError('name');
            }
          }}
          placeholder="Seu nome"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          error={errors.name}
        />
        <Input
          label="E-mail"
          value={email}
          onChangeText={value => {
            setEmail(value);
            if (errors.email) {
              clearError('email');
            }
          }}
          placeholder="piloto@speedbike.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          error={errors.email}
        />
        <PasswordField
          value={password}
          onChangeText={value => {
            setPassword(value);
            if (errors.password) {
              clearError('password');
            }
          }}
          error={errors.password}
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <PasswordField
          label="Confirmar senha"
          value={confirmation}
          onChangeText={value => {
            setConfirmation(value);
            if (errors.confirmation) {
              clearError('confirmation');
            }
          }}
          error={errors.confirmation}
          placeholder="Repita a senha"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {errors.form ? (
          <Text style={screenStyles.error}>{errors.form}</Text>
        ) : null}
        <Button label="Criar conta" onPress={submit} loading={loading} />
      </Card>

      <View style={styles.footerRow}>
        <Text style={styles.footerText}>Já tem conta?</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => navigation.goBack()}>
          <Text style={styles.footerLink}>Entrar</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  topSpacer: {
    width: 40,
  },
  intro: {
    gap: spacing.xs,
  },
  overline: {
    ...typography.overline,
    fontSize: 10,
    color: colors.primary,
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  formLabel: {
    ...typography.overline,
    fontSize: 10,
  },
  formRule: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  footerText: {
    fontSize: 14,
    color: colors.muted,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
});
