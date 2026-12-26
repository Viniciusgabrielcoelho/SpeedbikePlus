import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button, Input, ModalSheet } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import type { InjectionMap } from '../../types';

interface PrivateMapsSheetProps {
  visible: boolean;
  onClose: () => void;
  privateMaps: InjectionMap[];
  sourceMap: InjectionMap | null;
  originalMapId?: string;
  onOpen: (id: string) => void;
  onCreate: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface RowIconButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
}

function RowIconButton({
  icon,
  label,
  onPress,
  disabled = false,
  tone = 'default',
}: RowIconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.rowIcon,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <MaterialCommunityIcons
        name={icon}
        size={16}
        color={
          disabled ? colors.muted : tone === 'danger' ? colors.danger : colors.text
        }
      />
    </Pressable>
  );
}

export function PrivateMapsSheet({
  visible,
  onClose,
  privateMaps,
  sourceMap,
  originalMapId,
  onOpen,
  onCreate,
  onRename,
  onDuplicate,
  onDelete,
}: PrivateMapsSheetProps) {
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  useEffect(() => {
    if (!visible) {
      setNewName('');
      setRenamingId(null);
      setRenameValue('');
    }
  }, [visible]);

  const canDuplicateSource =
    sourceMap !== null &&
    !sourceMap.locked &&
    sourceMap.id !== originalMapId;

  const confirmDelete = (map: InjectionMap) => {
    Alert.alert(
      'Apagar mapa',
      `O mapa "${map.name}" será removido deste app. Essa ação não pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () => onDelete(map.id),
        },
      ],
    );
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} title="Mapas privados">
      <Text style={styles.intro}>
        Mapas privados ficam salvos apenas neste app e podem ser criados,
        renomeados ou duplicados a partir de um mapa editável.
      </Text>

      <View style={styles.sourceCard}>
        <View style={styles.sourceHeader}>
          <View style={styles.sourceIcon}>
            <MaterialCommunityIcons
              name="content-duplicate"
              size={18}
              color={canDuplicateSource ? colors.primary : colors.muted}
            />
          </View>
          <View style={styles.sourceText}>
            <Text style={styles.sourceLabel}>Duplicar do mapa em edição</Text>
            <Text style={styles.sourceName} numberOfLines={1}>
              {canDuplicateSource && sourceMap
                ? sourceMap.name
                : 'Nenhum mapa editável selecionado'}
            </Text>
          </View>
        </View>
        <Button
          label={
            canDuplicateSource && sourceMap
              ? `Duplicar "${sourceMap.name}"`
              : 'Duplicar mapa em edição'
          }
          variant="secondary"
          disabled={!canDuplicateSource}
          onPress={() => {
            if (sourceMap) {
              onDuplicate(sourceMap.id);
            }
          }}
        />
        {!canDuplicateSource ? (
          <Text style={styles.hint}>
            Selecione um mapa editável (Mapa 1, Mapa 2 ou privado) para duplicar.
          </Text>
        ) : null}
      </View>

      <View style={styles.createCard}>
        <Input
          label="Novo mapa privado"
          value={newName}
          onChangeText={setNewName}
          placeholder="Ex.: Pista - gasolina"
        />
        <Button
          label="Criar"
          disabled={!newName.trim()}
          onPress={() => {
            onCreate(newName);
            setNewName('');
          }}
        />
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Seus mapas</Text>
        <View style={styles.countPill}>
          <Text style={styles.countText}>{privateMaps.length}</Text>
        </View>
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {privateMaps.length === 0 ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons
              name="map-marker-off-outline"
              size={22}
              color={colors.muted}
            />
            <Text style={styles.hint}>Nenhum mapa privado criado ainda.</Text>
          </View>
        ) : (
          privateMaps.map(map => (
            <View key={map.id} style={styles.mapRow}>
              {renamingId === map.id ? (
                <View style={styles.renameBox}>
                  <Text style={styles.renameTitle}>Renomear mapa</Text>
                  <Input
                    value={renameValue}
                    onChangeText={setRenameValue}
                    autoFocus
                    placeholder="Nome do mapa"
                  />
                  <View style={styles.renameActions}>
                    <Button
                      label="Cancelar"
                      variant="ghost"
                      onPress={() => setRenamingId(null)}
                      style={styles.renameButton}
                    />
                    <Button
                      label="Salvar"
                      disabled={!renameValue.trim()}
                      onPress={() => {
                        onRename(map.id, renameValue);
                        setRenamingId(null);
                      }}
                      style={styles.renameButton}
                    />
                  </View>
                </View>
              ) : (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir mapa ${map.name}`}
                    onPress={() => {
                      onOpen(map.id);
                      onClose();
                    }}
                    style={styles.mapInfo}>
                    <View style={styles.mapIcon}>
                      <MaterialCommunityIcons
                        name={map.locked ? 'lock-outline' : 'map-marker'}
                        size={16}
                        color={map.locked ? colors.warning : colors.primary}
                      />
                    </View>
                    <View style={styles.mapText}>
                      <Text style={styles.mapName} numberOfLines={1}>
                        {map.name}
                      </Text>
                      <Text style={styles.mapMeta}>
                        {map.rpmBands.length} faixas de RPM ·{' '}
                        {map.locked ? 'bloqueado' : 'editável'}
                      </Text>
                    </View>
                  </Pressable>
                  <View style={styles.rowActions}>
                    <RowIconButton
                      icon="pencil-outline"
                      label={`Renomear ${map.name}`}
                      onPress={() => {
                        setRenamingId(map.id);
                        setRenameValue(map.name);
                      }}
                    />
                    <RowIconButton
                      icon="content-copy"
                      label={`Duplicar ${map.name}`}
                      disabled={map.locked}
                      onPress={() => onDuplicate(map.id)}
                    />
                    <RowIconButton
                      icon="trash-can-outline"
                      label={`Apagar ${map.name}`}
                      tone="danger"
                      onPress={() => confirmDelete(map)}
                    />
                  </View>
                </>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  intro: {
    ...typography.caption,
    lineHeight: 18,
  },
  hint: {
    ...typography.caption,
  },
  sourceCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  sourceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sourceIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceText: {
    flex: 1,
    gap: 1,
  },
  sourceLabel: {
    ...typography.caption,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  sourceName: {
    ...typography.body,
    fontWeight: '600',
  },
  createCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  listTitle: {
    ...typography.caption,
    flex: 1,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  countPill: {
    minWidth: 22,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  list: {
    maxHeight: 340,
  },
  listContent: {
    gap: spacing.sm,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  mapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  mapInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mapIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapText: {
    flex: 1,
    gap: 2,
  },
  mapName: {
    ...typography.body,
    fontWeight: '600',
  },
  mapMeta: {
    ...typography.caption,
    fontSize: 10,
  },
  rowActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
  renameBox: {
    flex: 1,
    gap: spacing.sm,
  },
  renameTitle: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '600',
  },
  renameActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  renameButton: {
    flex: 1,
  },
});
