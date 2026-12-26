import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Card } from '../../components';
import { useSecurityStore } from '../../store/useSecurityStore';
import { colors, spacing, typography } from '../../theme';
import { NumericPad } from './NumericPad';

type Stage = 'create' | 'confirm';

export function PinSetupCard() {
  const setPin = useSecurityStore(state => state.setPin);

  const [stage, setStage] = useState<Stage>('create');
  const [firstPin, setFirstPin] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleComplete = (pin: string) => {
    if (stage === 'create') {
      setFirstPin(pin);
      setValue('');
      setStage('confirm');
      setError(null);
      return;
    }

    if (pin !== firstPin) {
      setStage('create');
      setFirstPin('');
      setValue('');
      setError('As senhas não coincidem. Crie novamente.');
      return;
    }

    try {
      setPin(pin);
      setValue('');
      setError(null);
    } catch (cause) {
      setStage('create');
      setFirstPin('');
      setValue('');
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar a senha.',
      );
    }
  };

  return (
    <Card title="Segurança" subtitle="Senha de desbloqueio do módulo">
      <View style={styles.headlineRow}>
        <MaterialCommunityIcons
          name="shield-key-outline"
          size={30}
          color={colors.primary}
        />
        <Text style={styles.headline}>
          Seu módulo NÃO vem com senha de fábrica. Crie agora uma senha de 6
          dígitos
        </Text>
      </View>

      <Text style={styles.stage}>
        {stage === 'create' ? 'Crie sua senha' : 'Confirme sua senha'}
      </Text>

      <NumericPad
        value={value}
        onChange={setValue}
        onComplete={handleComplete}
        error={error !== null}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.note}>
        Guarde bem essa senha: ela será pedida pra desbloquear o mapa depois,
        sem apagar nada.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  headlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  headline: {
    ...typography.body,
    flex: 1,
    fontWeight: '600',
  },
  stage: {
    ...typography.subtitle,
    textAlign: 'center',
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    textAlign: 'center',
  },
  note: {
    ...typography.caption,
    lineHeight: 16,
    textAlign: 'center',
  },
});
