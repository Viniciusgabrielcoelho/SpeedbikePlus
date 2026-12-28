import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Badge, Button, Card, Input, ModalSheet, Screen } from '../components';
import { useSecurityStore } from '../store/useSecurityStore';
import { colors, radius, spacing, typography } from '../theme';
import { screenStyles } from './styles';

const PIN_LENGTH = 6;

type Feedback = { type: 'error' | 'success'; text: string } | null;

interface PinFieldProps {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  autoFocus?: boolean;
  hasError?: boolean;
}

/**
 * Entrada de PIN em 6 caixas com um TextInput oculto por trás.
 * Acessível: o leitor de tela anuncia a quantidade de dígitos digitados.
 */
function PinField({
  label,
  value,
  onChangeText,
  autoFocus = false,
  hasError = false,
}: PinFieldProps) {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  return (
    <View style={styles.pinWrapper}>
      {label ? <Text style={styles.pinLabel}>{label}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${
          label ?? 'Senha'
        }: ${value.length} de ${PIN_LENGTH} dígitos`}
        onPress={() => inputRef.current?.focus()}
        style={styles.pinRow}>
        {Array.from({ length: PIN_LENGTH }).map((_, index) => {
          const filled = index < value.length;
          const active = index === value.length;
          return (
            <View
              key={index}
              style={[
                styles.pinBox,
                filled && styles.pinBoxFilled,
                active && styles.pinBoxActive,
                hasError && styles.pinBoxError,
              ]}>
              <Text style={styles.pinDigit}>{filled ? '•' : ''}</Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={text =>
          onChangeText(text.replace(/\D/g, '').slice(0, PIN_LENGTH))
        }
        keyboardType="number-pad"
        maxLength={PIN_LENGTH}
        autoFocus={autoFocus}
        caretHidden
        accessibilityLabel={label ?? 'Senha de 6 dígitos'}
        style={styles.pinHiddenInput}
      />
    </View>
  );
}

export interface PinEntryModalProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
  onCancel: () => void;
  onUnlocked: () => void;
}

/**
 * Modal genérico de senha do acerto (6 dígitos).
 * Valida via useSecurityStore.unlock (PBKDF2 com salt e lockout progressivo).
 * Quando ainda não existe senha cadastrada, permite criar uma na hora.
 */
export function PinEntryModal({
  visible,
  title = 'Senha do acerto',
  subtitle,
  onCancel,
  onUnlocked,
}: PinEntryModalProps) {
  const pinHash = useSecurityStore(state => state.pinHash);
  const unlock = useSecurityStore(state => state.unlock);
  const savePin = useSecurityStore(state => state.setPin);

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const hasPin = Boolean(pinHash);

  useEffect(() => {
    if (visible) {
      setPin('');
      setConfirmPin('');
      setError(null);
    }
  }, [visible]);

  const canSubmit = hasPin
    ? pin.length === PIN_LENGTH
    : pin.length === PIN_LENGTH && confirmPin.length === PIN_LENGTH;

  const submit = () => {
    if (!hasPin) {
      if (pin !== confirmPin) {
        setError('As senhas não coincidem.');
        return;
      }
      try {
        savePin(pin);
        onUnlocked();
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : 'Não foi possível salvar a senha.',
        );
      }
      return;
    }

    if (unlock(pin)) {
      onUnlocked();
    } else {
      setError('Senha incorreta. Tente novamente.');
      setPin('');
    }
  };

  return (
    <ModalSheet visible={visible} onClose={onCancel} title={title}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <MaterialCommunityIcons
            name={hasPin ? 'lock-outline' : 'lock-plus-outline'}
            size={24}
            color={colors.primary}
          />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalOverline}>
            {hasPin ? 'Acesso protegido' : 'Primeira senha'}
          </Text>
          <Text style={styles.modalText}>
            {subtitle ??
              (hasPin
                ? 'Digite a senha de 6 dígitos para liberar o acerto.'
                : 'Nenhuma senha cadastrada. Crie uma senha de 6 dígitos para proteger seus mapas.')}
          </Text>
        </View>
      </View>

      {hasPin ? (
        <PinField
          value={pin}
          onChangeText={value => {
            setPin(value);
            setError(null);
          }}
          hasError={Boolean(error)}
          autoFocus
        />
      ) : (
        <>
          <PinField
            label="Nova senha"
            value={pin}
            onChangeText={value => {
              setPin(value);
              setError(null);
            }}
            hasError={Boolean(error)}
            autoFocus
          />
          <PinField
            label="Confirmar senha"
            value={confirmPin}
            onChangeText={value => {
              setConfirmPin(value);
              setError(null);
            }}
            hasError={Boolean(error)}
          />
        </>
      )}

      {error ? (
        <View style={styles.errorRow}>
          <MaterialCommunityIcons
            name="alert-circle-outline"
            size={14}
            color={colors.danger}
          />
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.modalActions}>
        <Button
          label="Cancelar"
          variant="secondary"
          onPress={onCancel}
          style={styles.modalAction}
        />
        <Button
          label={hasPin ? 'Desbloquear' : 'Criar senha'}
          disabled={!canSubmit}
          onPress={submit}
          style={styles.modalAction}
        />
      </View>
    </ModalSheet>
  );
}

/** Tela de segurança do app; hospeda o modal genérico de senha. */
export function PasswordModal() {
  const pinHash = useSecurityStore(state => state.pinHash);
  const locked = useSecurityStore(state => state.locked);
  const failedAttempts = useSecurityStore(state => state.failedAttempts);
  const lock = useSecurityStore(state => state.lock);
  const changePin = useSecurityStore(state => state.changePin);

  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [feedback, setFeedback] = useState<Feedback>(null);

  const changePassword = () => {
    const ok = changePin(currentPin, nextPin);
    setFeedback({
      type: ok ? 'success' : 'error',
      text: ok
        ? 'Senha atualizada.'
        : 'Senha atual incorreta ou nova senha inválida.',
    });
    if (ok) {
      setCurrentPin('');
      setNextPin('');
    }
  };

  return (
    <Screen scroll edges={['bottom']}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageOverline}>Proteção de ajustes</Text>
        <Text style={screenStyles.title}>Segurança</Text>
        <View style={styles.headerRule}>
          <View style={styles.headerRuleAccent} />
        </View>
        <Text style={screenStyles.subtitle}>
          Senha de 6 dígitos que protege o acerto dos mapas.
        </Text>
      </View>

      <Card title="Status">
        <View style={styles.statusBlock}>
          <View
            style={[
              styles.statusIcon,
              pinHash && (locked ? styles.statusIconLocked : styles.statusIconOpen),
            ]}>
            <MaterialCommunityIcons
              name={
                pinHash
                  ? locked
                    ? 'lock-outline'
                    : 'lock-open-outline'
                  : 'lock-plus-outline'
              }
              size={22}
              color={
                pinHash ? (locked ? colors.danger : colors.primary) : colors.muted
              }
            />
          </View>
          <View style={styles.statusInfo}>
            <View style={screenStyles.wrap}>
              <Badge
                label={
                  pinHash ? (locked ? 'Bloqueado' : 'Desbloqueado') : 'Sem senha'
                }
                tone={pinHash ? (locked ? 'danger' : 'success') : 'neutral'}
              />
              {failedAttempts > 0 ? (
                <Badge label={`${failedAttempts} tentativa(s)`} tone="warning" />
              ) : null}
            </View>
            <Text style={styles.statusHint}>
              {pinHash
                ? locked
                  ? 'A senha é exigida para visualizar mapas bloqueados.'
                  : 'Os mapas bloqueados podem ser liberados com a sua senha.'
                : 'Cadastre uma senha para poder bloquear mapas de injeção e ignição.'}
            </Text>
          </View>
        </View>
        {pinHash ? (
          <Button
            label={locked ? 'Desbloquear com senha' : 'Bloquear agora'}
            variant={locked ? 'primary' : 'danger'}
            onPress={() => {
              if (locked) {
                setPinModalVisible(true);
              } else {
                lock();
                setFeedback({ type: 'success', text: 'App bloqueado.' });
              }
            }}
          />
        ) : (
          <Button
            label="Criar senha de 6 dígitos"
            onPress={() => setPinModalVisible(true)}
          />
        )}
      </Card>

      {pinHash && !locked ? (
        <Card title="Trocar senha" subtitle="Confirme a senha atual antes.">
          <Input
            label="Senha atual"
            value={currentPin}
            onChangeText={setCurrentPin}
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            placeholder="••••••"
          />
          <Input
            label="Nova senha"
            value={nextPin}
            onChangeText={setNextPin}
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            placeholder="••••••"
          />
          <Button
            label="Salvar nova senha"
            variant="secondary"
            disabled={currentPin.length !== 6 || nextPin.length !== 6}
            onPress={changePassword}
          />
        </Card>
      ) : null}

      {feedback ? (
        <View
          style={[
            styles.feedback,
            feedback.type === 'error'
              ? styles.feedbackError
              : styles.feedbackSuccess,
          ]}>
          <MaterialCommunityIcons
            name={
              feedback.type === 'error'
                ? 'alert-circle-outline'
                : 'check-circle-outline'
            }
            size={16}
            color={feedback.type === 'error' ? colors.danger : colors.primary}
          />
          <Text
            style={
              feedback.type === 'error'
                ? styles.feedbackErrorText
                : styles.feedbackSuccessText
            }>
            {feedback.text}
          </Text>
        </View>
      ) : null}

      <View style={styles.footerNote}>
        <MaterialCommunityIcons
          name="information-outline"
          size={16}
          color={colors.muted}
        />
        <Text style={[screenStyles.note, styles.footerText]}>
          O PIN usa PBKDF2WithHmacSHA256 com salt único e a senha do módulo fica
          no AndroidKeyStore (AES/GCM). Hashes FNV-1a antigos são migrados
          automaticamente no primeiro uso.
        </Text>
      </View>

      <PinEntryModal
        visible={pinModalVisible}
        onCancel={() => setPinModalVisible(false)}
        onUnlocked={() => {
          setPinModalVisible(false);
          setFeedback({ type: 'success', text: 'Senha validada.' });
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    gap: spacing.xs,
  },
  pageOverline: {
    ...typography.overline,
    fontSize: 10,
    color: colors.primary,
  },
  headerRule: {
    height: 1,
    backgroundColor: colors.border,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  headerRuleAccent: {
    width: 56,
    height: 1,
    backgroundColor: colors.primary,
  },
  statusBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  statusIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusIconOpen: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  statusIconLocked: {
    backgroundColor: colors.dangerMuted,
    borderColor: colors.danger,
  },
  statusInfo: {
    flex: 1,
    gap: spacing.sm,
  },
  statusHint: {
    ...typography.caption,
    lineHeight: 16,
  },
  feedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
  },
  feedbackSuccess: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  feedbackError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerMuted,
  },
  feedbackSuccessText: {
    ...typography.caption,
    flex: 1,
    color: colors.primary,
    fontWeight: '600',
  },
  feedbackErrorText: {
    ...typography.caption,
    flex: 1,
    color: colors.danger,
    fontWeight: '600',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  footerText: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  modalHeaderText: {
    flex: 1,
    gap: 2,
  },
  modalOverline: {
    ...typography.overline,
    fontSize: 9,
    color: colors.primary,
  },
  modalIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalText: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 20,
  },
  pinWrapper: {
    gap: spacing.xs,
  },
  pinLabel: {
    ...typography.caption,
    color: colors.text,
  },
  pinRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pinBox: {
    flex: 1,
    height: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinBoxFilled: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  pinBoxActive: {
    borderColor: colors.primary,
  },
  pinBoxError: {
    borderColor: colors.danger,
  },
  pinDigit: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
  },
  pinHiddenInput: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  error: {
    ...typography.caption,
    flex: 1,
    color: colors.danger,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  modalAction: {
    flex: 1,
  },
});
