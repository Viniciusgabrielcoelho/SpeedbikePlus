import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button, Card, Input, ModalSheet } from '../../components';
import { useSecurityStore } from '../../store/useSecurityStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { colors, spacing, typography } from '../../theme';
import { ProgressBar } from './ProgressBar';
import { simulateEraseData, simulateModuleReset } from './moduleMock';

type Task = 'reset' | 'erase';

interface TaskResult {
  task: Task;
  ok: boolean;
}

export function ModuleMaintenanceCard() {
  const resetSettings = useSettingsStore(state => state.resetSettings);
  const resetSecurity = useSecurityStore(state => state.resetSecurity);

  const [confirmTask, setConfirmTask] = useState<Task | null>(null);
  const [resetReady, setResetReady] = useState(false);
  const [eraseInput, setEraseInput] = useState('');
  const [running, setRunning] = useState<Task | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<TaskResult | null>(null);

  const openTask = (task: Task) => {
    setConfirmTask(task);
    setResetReady(false);
    setEraseInput('');
  };

  const startReset = async () => {
    setConfirmTask(null);
    setResult(null);
    setRunning('reset');
    setProgress(0);
    const ok = await simulateModuleReset(setProgress);
    setRunning(null);
    setResult({ task: 'reset', ok });
  };

  const eraseConfirmed = eraseInput.trim().toUpperCase() === 'APAGAR';

  const startErase = async () => {
    if (!eraseConfirmed) {
      return;
    }
    setConfirmTask(null);
    setResult(null);
    setRunning('erase');
    setProgress(0);
    await simulateEraseData(setProgress);
    resetSettings();
    resetSecurity();
    setRunning(null);
    setResult({ task: 'erase', ok: true });
  };

  return (
    <Card
      title="Manutenção do módulo"
      subtitle="Reset e limpeza dos dados gravados no módulo.">
      {running ? (
        <View style={styles.progressBlock}>
          <Text style={styles.progressOverline}>Operação em andamento</Text>
          <Text style={styles.runningLabel}>
            {running === 'reset'
              ? 'Resetando módulo...'
              : 'Apagando dados do módulo...'}
          </Text>
          <ProgressBar
            progress={progress}
            tone={running === 'erase' ? 'danger' : 'primary'}
          />
          <Text style={styles.percent}>{Math.round(progress * 100)}%</Text>
        </View>
      ) : (
        <View style={styles.actions}>
          <View style={styles.actionBlock}>
            <Text style={styles.actionHint}>
              Reinicia o módulo mantendo os ajustes atuais.
            </Text>
            <Button
              label="Resetar módulo"
              variant="secondary"
              onPress={() => openTask('reset')}
            />
          </View>
          <View style={[styles.actionBlock, styles.actionBlockDanger]}>
            <Text style={[styles.actionHint, styles.actionHintDanger]}>
              Apaga senhas e configurações. Não pode ser desfeito.
            </Text>
            <Button
              label="Apagar dados do módulo"
              variant="danger"
              onPress={() => openTask('erase')}
            />
          </View>
        </View>
      )}

      {result?.task === 'reset' ? (
        result.ok ? (
          <View style={styles.resultRow}>
            <MaterialCommunityIcons
              name="check-circle-outline"
              size={18}
              color={colors.primary}
            />
            <Text style={styles.success}>
              O módulo foi resetado com sucesso.
            </Text>
          </View>
        ) : (
          <View style={styles.resultBlock}>
            <View style={styles.resultRow}>
              <MaterialCommunityIcons
                name="alert-circle-outline"
                size={18}
                color={colors.danger}
              />
              <Text style={styles.error}>
                Ocorreu um erro ao tentar resetar o módulo.
              </Text>
            </View>
            <Button
              label="Tentar novamente"
              variant="ghost"
              onPress={() => openTask('reset')}
            />
          </View>
        )
      ) : null}

      {result?.task === 'erase' && result.ok ? (
        <View style={styles.resultRow}>
          <MaterialCommunityIcons
            name="check-circle-outline"
            size={18}
            color={colors.primary}
          />
          <Text style={styles.success}>
            Todos os dados do módulo foram apagados. O dispositivo voltou ao
            estado de fábrica.
          </Text>
        </View>
      ) : null}

      <ModalSheet
        visible={confirmTask === 'reset'}
        onClose={() => setConfirmTask(null)}
        title="Reset do módulo">
        <View style={styles.modalNotice}>
          <MaterialCommunityIcons
            name="information-outline"
            size={18}
            color={colors.accent}
          />
          <Text style={styles.body}>
            Para realizar o reset do dispositivo, desligue a rotação do motor e
            mantenha o veículo parado, com a chave na posição ON.
          </Text>
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: resetReady }}
          style={[styles.checkRow, resetReady && styles.checkRowReady]}
          onPress={() => setResetReady(value => !value)}>
          <MaterialCommunityIcons
            name={resetReady ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={24}
            color={resetReady ? colors.primary : colors.muted}
          />
          <Text style={styles.checkLabel}>
            O motor está desligado e o veículo está parado com a chave em ON.
          </Text>
        </Pressable>
        <Button
          label="Iniciar reset"
          variant="danger"
          disabled={!resetReady}
          onPress={() => {
            void startReset();
          }}
        />
        <Button
          label="Cancelar"
          variant="ghost"
          onPress={() => setConfirmTask(null)}
        />
      </ModalSheet>

      <ModalSheet
        visible={confirmTask === 'erase'}
        onClose={() => setConfirmTask(null)}
        title="Apagar dados do módulo">
        <View style={[styles.modalNotice, styles.modalNoticeDanger]}>
          <MaterialCommunityIcons
            name="alert-outline"
            size={18}
            color={colors.danger}
          />
          <Text style={styles.body}>
            Essa ação irá apagar todos os dados do módulo SpeedBike, incluindo
            senhas, configurações personalizadas e dados de emparelhamento.
            Esta operação não pode ser desfeita.
          </Text>
        </View>
        <Input
          label="Digite APAGAR para confirmar"
          value={eraseInput}
          onChangeText={setEraseInput}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="APAGAR"
        />
        <Button
          label="Apagar dados"
          variant="danger"
          disabled={!eraseConfirmed}
          onPress={() => {
            void startErase();
          }}
        />
        <Button
          label="Cancelar"
          variant="ghost"
          onPress={() => setConfirmTask(null)}
        />
      </ModalSheet>
    </Card>
  );
}

const styles = StyleSheet.create({
  progressBlock: {
    gap: spacing.sm,
  },
  progressOverline: {
    ...typography.overline,
    fontSize: 10,
  },
  runningLabel: {
    ...typography.body,
    fontWeight: '600',
  },
  percent: {
    ...typography.metric,
    fontSize: 22,
    color: colors.primary,
    textAlign: 'right',
  },
  actions: {
    gap: spacing.md,
  },
  actionBlock: {
    gap: spacing.sm,
  },
  actionBlockDanger: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionHint: {
    ...typography.caption,
    lineHeight: 16,
  },
  actionHintDanger: {
    color: colors.danger,
  },
  success: {
    ...typography.body,
    flex: 1,
    color: colors.primary,
    lineHeight: 22,
  },
  error: {
    ...typography.body,
    flex: 1,
    color: colors.danger,
    lineHeight: 22,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  resultBlock: {
    gap: spacing.sm,
  },
  modalNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  modalNoticeDanger: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerMuted,
  },
  body: {
    ...typography.body,
    flex: 1,
    lineHeight: 22,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  checkRowReady: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  checkLabel: {
    ...typography.caption,
    flex: 1,
    lineHeight: 16,
  },
});
