import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { MAX_PIN_ATTEMPTS, useSecurityStore } from '../../store/useSecurityStore';
import { colors, spacing, typography } from '../../theme';
import { HoldToConfirm } from './HoldToConfirm';
import { NumericPad } from './NumericPad';

interface LockOverlayProps {
  visible: boolean;
  onClose: () => void;
}

function formatSeconds(total: number): string {
  const seconds = Math.max(0, Math.ceil(total));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}min ${rest.toString().padStart(2, '0')}s`;
}

export function LockOverlay({ visible, onClose }: LockOverlayProps) {
  const unlock = useSecurityStore(state => state.unlock);
  const resetSecurity = useSecurityStore(state => state.resetSecurity);
  const clearExpiredLockout = useSecurityStore(
    state => state.clearExpiredLockout,
  );
  const failedAttempts = useSecurityStore(state => state.failedAttempts);
  const lockedUntil = useSecurityStore(state => state.lockedUntil);

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const lockoutActive = lockedUntil !== null && lockedUntil > now;
  const remainingSeconds =
    lockoutActive && lockedUntil !== null
      ? Math.ceil((lockedUntil - now) / 1000)
      : 0;
  const attemptsLeft = Math.max(0, MAX_PIN_ATTEMPTS - failedAttempts);

  useEffect(() => {
    if (visible) {
      setPin('');
      setError(null);
      setForgotOpen(false);
      setNow(Date.now());
    }
  }, [visible]);

  useEffect(() => {
    if (lockedUntil === null) {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  useEffect(() => {
    if (lockedUntil !== null && now >= lockedUntil) {
      clearExpiredLockout();
      setError(null);
    }
  }, [lockedUntil, now, clearExpiredLockout]);

  const handleComplete = (entered: string) => {
    const ok = unlock(entered);
    setPin('');
    if (ok) {
      setError(null);
      onClose();
      return;
    }
    const state = useSecurityStore.getState();
    if (state.lockedUntil !== null && state.lockedUntil > Date.now()) {
      setError('Senha incorreta. Tente novamente.');
    } else {
      setError('Essa não é a senha de desbloqueio do módulo.');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            hitSlop={12}
            onPress={onClose}>
            <MaterialCommunityIcons
              name="close"
              size={24}
              color={colors.muted}
            />
          </Pressable>
        </View>

        <View style={styles.content}>
          <View style={styles.iconWrap}>
            <MaterialCommunityIcons
              name="shield-lock-outline"
              size={48}
              color={colors.primary}
            />
          </View>
          <Text style={styles.title}>Veículo Bloqueado</Text>
          <Text style={styles.subtitle}>
            Digite sua senha de 6 dígitos para desbloquear o módulo.
          </Text>

          {forgotOpen ? (
            <View style={styles.forgotBox}>
              <Text style={styles.forgotTitle}>Apagar senhas salvas</Text>
              <Text style={styles.caption}>
                Se você esqueceu a senha, será necessário apagar as senhas
                salvas neste aplicativo. Mapas e configurações do módulo não
                serão apagados, mas você precisará criar uma nova senha.
              </Text>
              <HoldToConfirm
                label="Segure por 3 segundos para apagar"
                holdingLabel="Apagando senhas..."
                durationMs={3000}
                onConfirm={() => {
                  onClose();
                  resetSecurity();
                }}
              />
              <Pressable onPress={() => setForgotOpen(false)}>
                <Text style={styles.link}>Voltar</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <NumericPad
                value={pin}
                onChange={setPin}
                onComplete={handleComplete}
                disabled={lockoutActive}
                error={error !== null}
              />

              {error ? <Text style={styles.error}>{error}</Text> : null}

              {lockoutActive ? (
                <Text style={styles.warning}>
                  Muitas tentativas incorretas. Aguarde{' '}
                  {formatSeconds(remainingSeconds)} para tentar novamente.
                </Text>
              ) : failedAttempts > 0 ? (
                <Text style={styles.caption}>
                  Tentativas restantes: {attemptsLeft}
                </Text>
              ) : null}

              <Pressable
                onPress={() => {
                  setForgotOpen(true);
                  setError(null);
                  setPin('');
                }}>
                <Text style={styles.link}>Esqueci a senha</Text>
              </Pressable>
            </>
          )}

          <Text style={styles.footerNote}>
            Se o módulo ficar sem bateria, o desbloqueio não será possível até
            recarregar o dispositivo.
          </Text>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  title: {
    ...typography.title,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.body,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 320,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    textAlign: 'center',
  },
  warning: {
    ...typography.caption,
    color: colors.warning,
    textAlign: 'center',
  },
  caption: {
    ...typography.caption,
    lineHeight: 16,
    textAlign: 'center',
  },
  link: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
    textAlign: 'center',
  },
  forgotBox: {
    alignSelf: 'stretch',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  forgotTitle: {
    ...typography.subtitle,
    textAlign: 'center',
  },
  footerNote: {
    ...typography.caption,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
