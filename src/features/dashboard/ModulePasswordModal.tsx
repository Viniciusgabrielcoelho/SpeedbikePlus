import React, { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Button, Input, ModalSheet } from '../../components';
import { colors, spacing, typography } from '../../theme';

interface ModulePasswordModalProps {
  visible: boolean;
  loading?: boolean;
  error?: string | null;
  onCancel: () => void;
  onSubmit: (password: string) => Promise<boolean>;
}

/**
 * Pede a senha do módulo quando ele exige autenticação para liberar
 * a telemetria. A senha de fábrica pode ser derivada da série do módulo
 * (ver docs/PROTOCOL.md), mas a digitada tem prioridade.
 */
export function ModulePasswordModal({
  visible,
  loading = false,
  error,
  onCancel,
  onSubmit,
}: ModulePasswordModalProps) {
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setPassword('');
      setLocalError(null);
    }
  }, [visible]);

  const submit = async () => {
    if (password.length < 4) {
      setLocalError('Digite ao menos 4 dígitos.');
      return;
    }
    setLocalError(null);
    const ok = await onSubmit(password);
    if (!ok) {
      setPassword('');
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onCancel}
      title="Senha do módulo">
      <Text style={styles.text}>
        O módulo está conectado, mas ainda não liberou a telemetria. Digite a
        senha numérica do módulo (a mesma usada no app oficial). Ela fica
        guardada neste aparelho para as próximas conexões.
      </Text>
      <Input
        label="Senha do módulo"
        value={password}
        onChangeText={value => setPassword(value.replace(/\D/g, ''))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={8}
        placeholder="••••"
        autoFocus
        error={localError ?? error ?? undefined}
      />
      <Button label="Autenticar" loading={loading} onPress={() => void submit()} />
      <Button label="Agora não" variant="ghost" onPress={onCancel} />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  text: {
    ...typography.caption,
    color: colors.text,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
});
