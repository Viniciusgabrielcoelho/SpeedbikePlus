import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button, Card, ModalSheet } from '../../components';
import { useSettingsStore } from '../../store/useSettingsStore';
import { colors, radius, spacing, typography } from '../../theme';
import { ProgressBar } from './ProgressBar';
import {
  LATEST_FIRMWARE_VERSION,
  customFirmwareFiles,
  delay,
  officialFirmwareRelease,
  simulateFirmwareUpdate,
  type CustomFirmwareFile,
} from './moduleMock';

type UpdateSource =
  | { kind: 'official' }
  | { kind: 'custom'; file: CustomFirmwareFile };

type Phase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'upToDate'
  | 'updating'
  | 'success'
  | 'error';

export function FirmwareUpdateCard() {
  const installedVersion = useSettingsStore(
    state => state.moduleFirmwareVersion,
  );
  const setModuleFirmwareVersion = useSettingsStore(
    state => state.setModuleFirmwareVersion,
  );

  const [phase, setPhase] = useState<Phase>('idle');
  const [source, setSource] = useState<UpdateSource>({ kind: 'official' });
  const [progress, setProgress] = useState(0);
  const [notesVisible, setNotesVisible] = useState(false);
  const [customVisible, setCustomVisible] = useState(false);

  const hasUpdate = installedVersion !== LATEST_FIRMWARE_VERSION;

  const checkForUpdate = async () => {
    setPhase('checking');
    await delay(1200);
    setPhase(hasUpdate ? 'available' : 'upToDate');
  };

  const startUpdate = async (target: UpdateSource) => {
    setSource(target);
    setProgress(0);
    setPhase('updating');
    const valid = target.kind === 'official' ? true : target.file.valid;
    const ok = await simulateFirmwareUpdate(valid, setProgress);
    if (ok) {
      if (target.kind === 'official') {
        setModuleFirmwareVersion(LATEST_FIRMWARE_VERSION);
      }
      setPhase('success');
    } else {
      setPhase('error');
    }
  };

  const renderState = () => {
    switch (phase) {
      case 'checking':
        return (
          <View style={styles.inline}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.caption}>Verificando atualização...</Text>
          </View>
        );
      case 'available':
        return (
          <>
            <View style={styles.inline}>
              <Badge label="Atualização disponível" tone="warning" />
            </View>
            <Text style={styles.body}>
              Há uma atualização disponível. Deseja atualizar?
            </Text>
            <Text style={styles.caption}>
              Versão {officialFirmwareRelease.version} ·{' '}
              {officialFirmwareRelease.sizeMb} MB
            </Text>
            <Button
              label="Ver notas da atualização"
              variant="secondary"
              onPress={() => setNotesVisible(true)}
            />
            <Button
              label="Atualizar agora"
              onPress={() => {
                void startUpdate({ kind: 'official' });
              }}
            />
            <Button
              label="Depois"
              variant="ghost"
              onPress={() => setPhase('idle')}
            />
          </>
        );
      case 'upToDate':
        return (
          <>
            <View style={styles.inline}>
              <Badge label="Tudo atualizado" tone="success" />
            </View>
            <Text style={styles.body}>
              Nenhuma atualização disponível. Seu módulo já está na versão mais
              recente.
            </Text>
            <Button
              label="Verificar novamente"
              variant="ghost"
              onPress={() => {
                void checkForUpdate();
              }}
            />
          </>
        );
      case 'updating':
        return (
          <View style={styles.updateBlock}>
            <View style={styles.updateHeader}>
              <Text style={styles.progressOverline}>Atualizando...</Text>
              <Text style={styles.percent}>
                {Math.round(progress * 100)}%
              </Text>
            </View>
            <ProgressBar progress={progress} />
            <Text style={styles.caption}>
              Não desligue o módulo nem saia do aplicativo durante a
              atualização.
            </Text>
          </View>
        );
      case 'success':
        return (
          <>
            <View style={styles.inline}>
              <MaterialCommunityIcons
                name="check-circle-outline"
                size={28}
                color={colors.primary}
              />
              <Text style={styles.successTitle}>Atualização Concluída!!!</Text>
            </View>
            <Text style={styles.caption}>
              {source.kind === 'official'
                ? `Firmware v${LATEST_FIRMWARE_VERSION} instalado com sucesso.`
                : `Firmware customizado "${source.file.name}" aplicado com sucesso.`}
            </Text>
            <Button label="Concluir" onPress={() => setPhase('idle')} />
          </>
        );
      case 'error':
        return (
          <>
            <View style={styles.inline}>
              <MaterialCommunityIcons
                name="alert-circle-outline"
                size={28}
                color={colors.danger}
              />
              <Text style={styles.errorTitle}>
                Houve um erro na atualização. Tente novamente.
              </Text>
            </View>
            <Button
              label="Tentar novamente"
              onPress={() => {
                void startUpdate(source);
              }}
            />
            <Button
              label="Escolher outro arquivo"
              variant="ghost"
              onPress={() => setCustomVisible(true)}
            />
          </>
        );
      case 'idle':
      default:
        return (
          <>
            <Text style={styles.caption}>
              Verifique se há uma nova versão do firmware disponível para o
              módulo.
            </Text>
            <Button
              label="Verificar atualização"
              onPress={() => {
                void checkForUpdate();
              }}
            />
          </>
        );
    }
  };

  return (
    <Card
      title="Atualização de firmware"
      subtitle="Pacote oficial e arquivos customizados.">
      <View style={styles.versionPanel}>
        <View style={styles.versionBlock}>
          <Text style={styles.versionLabel}>Instalada</Text>
          <Text style={styles.versionValue}>v{installedVersion}</Text>
        </View>
        <MaterialCommunityIcons
          name="arrow-right"
          size={18}
          color={colors.muted}
        />
        <View style={[styles.versionBlock, styles.versionBlockRight]}>
          <Text style={styles.versionLabel}>Última</Text>
          <Text
            style={[
              styles.versionValue,
              hasUpdate && styles.versionValueAlert,
            ]}>
            v{LATEST_FIRMWARE_VERSION}
          </Text>
        </View>
      </View>

      {renderState()}

      {phase !== 'updating' && phase !== 'checking' ? (
        <Button
          label="Atualização customizada"
          variant="ghost"
          onPress={() => setCustomVisible(true)}
        />
      ) : null}

      <ModalSheet
        visible={notesVisible}
        onClose={() => setNotesVisible(false)}
        title={`Notas da versão ${officialFirmwareRelease.version}`}>
        {officialFirmwareRelease.notes.map(note => (
          <View key={note} style={styles.noteRow}>
            <MaterialCommunityIcons
              name="check"
              size={18}
              color={colors.primary}
            />
            <Text style={styles.noteText}>{note}</Text>
          </View>
        ))}
        <Button
          label="Atualizar agora"
          onPress={() => {
            setNotesVisible(false);
            void startUpdate({ kind: 'official' });
          }}
        />
        <Button
          label="Cancelar"
          variant="ghost"
          onPress={() => setNotesVisible(false)}
        />
      </ModalSheet>

      <ModalSheet
        visible={customVisible}
        onClose={() => setCustomVisible(false)}
        title="Atualização customizada">
        <Text style={styles.caption}>
          Escolha um arquivo de firmware para simular a atualização. Os
          arquivos abaixo são fictícios.
        </Text>
        {customFirmwareFiles.map(file => (
          <Pressable
            key={file.id}
            accessibilityRole="button"
            onPress={() => {
              setCustomVisible(false);
              void startUpdate({ kind: 'custom', file });
            }}
            style={({ pressed }) => [
              styles.fileRow,
              pressed && styles.filePressed,
            ]}>
            <View style={styles.fileIcon}>
              <MaterialCommunityIcons
                name="file-cog-outline"
                size={22}
                color={colors.primary}
              />
            </View>
            <View style={styles.fileText}>
              <Text style={styles.fileName}>{file.name}</Text>
              <Text style={styles.caption}>{file.description}</Text>
            </View>
            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={colors.muted}
            />
          </Pressable>
        ))}
        <Button
          label="Cancelar"
          variant="ghost"
          onPress={() => setCustomVisible(false)}
        />
      </ModalSheet>
    </Card>
  );
}

const styles = StyleSheet.create({
  versionPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  versionBlock: {
    gap: 2,
  },
  versionBlockRight: {
    alignItems: 'flex-end',
  },
  versionLabel: {
    ...typography.overline,
    fontSize: 9,
  },
  versionValue: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.3,
  },
  versionValueAlert: {
    color: colors.warning,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  body: {
    ...typography.body,
  },
  caption: {
    ...typography.caption,
    lineHeight: 16,
  },
  updateBlock: {
    gap: spacing.sm,
  },
  updateHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  progressOverline: {
    ...typography.overline,
    fontSize: 10,
  },
  percent: {
    ...typography.metric,
    fontSize: 24,
    color: colors.primary,
  },
  successTitle: {
    ...typography.subtitle,
    color: colors.primary,
    flex: 1,
  },
  errorTitle: {
    ...typography.body,
    color: colors.danger,
    flex: 1,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  noteText: {
    ...typography.body,
    flex: 1,
    color: colors.muted,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  filePressed: {
    opacity: 0.75,
  },
  fileIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
  },
  fileText: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    ...typography.body,
    fontWeight: '600',
  },
});
