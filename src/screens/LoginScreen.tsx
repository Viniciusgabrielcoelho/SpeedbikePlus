import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button, Card, Input, Screen } from '../components';
import {
  PasswordField,
  validateEmail,
  validatePassword,
} from '../features/account';
import type { RootStackParamList } from '../navigation/types';
import { useAuthStore } from '../store/useAuthStore';
import { colors, radius, spacing } from '../theme';
import { screenStyles } from './styles';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const login = useAuthStore(state => state.login);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (loading) {
      return;
    }
    const nextEmailError = validateEmail(email);
    const nextPasswordError = validatePassword(password);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setFormError(null);
    if (nextEmailError || nextPasswordError) {
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
    } catch (cause) {
      setFormError(
        cause instanceof Error ? cause.message : 'Não foi possível entrar.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.hero}>
        <View style={styles.overlineRow}>
          <View style={styles.overlineRule} />
          <Text style={styles.overline}>Sistema de injeção</Text>
          <View style={styles.overlineRule} />
        </View>

        <View style={styles.logoRingOuter}>
          <View style={styles.logoRingInner}>
            <View style={styles.logoCore}>
              <MaterialCommunityIcons
                name="motorbike"
                size={38}
                color={colors.primary}
              />
            </View>
          </View>
          <View style={styles.logoMark} />
        </View>

        <Text style={styles.brand}>
          Speedbike<Text style={styles.brandPlus}>+</Text>
        </Text>

        <View style={styles.brandLineRow}>
          <View style={styles.brandLine} />
          <View style={styles.brandDiamond} />
          <View style={styles.brandLine} />
        </View>

        <Text style={styles.tagline}>
          Controle do módulo de injeção da sua moto.
        </Text>
      </View>

      <Card title="Entrar" subtitle="Use seu e-mail e senha para continuar.">
        <Input
          label="E-mail"
          value={email}
          onChangeText={value => {
            setEmail(value);
            if (emailError) {
              setEmailError(null);
            }
          }}
          placeholder="piloto@speedbike.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          error={emailError ?? undefined}
        />
        <PasswordField
          value={password}
          onChangeText={value => {
            setPassword(value);
            if (passwordError) {
              setPasswordError(null);
            }
          }}
          error={passwordError ?? undefined}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {formError ? (
          <Text style={screenStyles.error}>{formError}</Text>
        ) : null}
        <Button label="Entrar" onPress={submit} loading={loading} />
      </Card>

      <View style={styles.footerRow}>
        <Text style={styles.footerText}>Ainda não tem conta?</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => navigation.navigate('SignUp')}>
          <Text style={styles.footerLink}>Criar conta</Text>
        </Pressable>
      </View>

      <View style={styles.demoNote}>
        <MaterialCommunityIcons
          name="shield-lock-outline"
          size={16}
          color={colors.muted}
        />
        <Text style={[screenStyles.note, styles.demoText]}>
          Autenticação local de demonstração: seus dados ficam neste aparelho.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  overlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  overlineRule: {
    width: 24,
    height: 1,
    backgroundColor: colors.borderStrong,
  },
  overline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  logoRingOuter: {
    width: 112,
    height: 112,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  logoRingInner: {
    width: 92,
    height: 92,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCore: {
    width: 68,
    height: 68,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.55)',
  },
  logoMark: {
    position: 'absolute',
    top: -4,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  brand: {
    fontSize: 36,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.4,
  },
  brandPlus: {
    color: colors.primary,
  },
  brandLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  brandLine: {
    width: 30,
    height: 1,
    backgroundColor: colors.borderStrong,
  },
  brandDiamond: {
    width: 6,
    height: 6,
    backgroundColor: colors.primary,
    transform: [{ rotate: '45deg' }],
  },
  tagline: {
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
    letterSpacing: 0.2,
    lineHeight: 18,
    paddingHorizontal: spacing.lg,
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
  demoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  demoText: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
