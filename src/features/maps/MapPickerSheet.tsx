import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge, ModalSheet } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import type { InjectionMap } from '../../types';

interface MapPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  maps: InjectionMap[];
  selectedId: string | null;
  originalMapId?: string;
  onSelect: (id: string) => void;
}

export function MapPickerSheet({
  visible,
  onClose,
  maps,
  selectedId,
  originalMapId,
  onSelect,
}: MapPickerSheetProps) {
  return (
    <ModalSheet visible={visible} onClose={onClose} title="Trocar mapa">
      <Text style={styles.intro}>
        Selecione o mapa de destino do acerto. Mapas protegidos precisam ser
        desbloqueados antes de receber alterações.
      </Text>
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {maps.map(map => {
          const isOriginal = map.id === originalMapId;
          const selected = map.id === selectedId;
          return (
            <Pressable
              key={map.id}
              accessibilityRole="button"
              accessibilityLabel={`Selecionar mapa ${map.name}`}
              accessibilityState={{ selected }}
              onPress={() => {
                onSelect(map.id);
                onClose();
              }}
              style={[styles.row, selected && styles.rowSelected]}>
              <View style={[styles.iconBox, selected && styles.iconBoxSelected]}>
                <MaterialCommunityIcons
                  name={
                    isOriginal
                      ? 'map-marker'
                      : map.isPrivate
                        ? 'map-marker-star'
                        : 'map-marker'
                  }
                  size={18}
                  color={
                    selected
                      ? colors.primary
                      : isOriginal
                        ? colors.warning
                        : colors.text
                  }
                />
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[styles.rowTitle, selected && styles.rowTitleSelected]}
                  numberOfLines={1}>
                  {map.name}
                </Text>
                <Text style={styles.rowMeta}>
                  {map.rpmBands.length} faixas RPM · {map.loadBands.length}{' '}
                  cargas
                </Text>
                <View style={styles.badges}>
                  {isOriginal ? <Badge label="Original" tone="warning" /> : null}
                  {map.isPrivate ? <Badge label="Privado" tone="warning" /> : null}
                  {isOriginal ? (
                    <Badge label="Somente leitura" tone="neutral" />
                  ) : map.locked ? (
                    <Badge label="Bloqueado" tone="danger" />
                  ) : (
                    <Badge label="Editável" tone="success" />
                  )}
                </View>
              </View>
              <View style={[styles.check, selected && styles.checkSelected]}>
                <MaterialCommunityIcons
                  name={selected ? 'check' : 'chevron-right'}
                  size={16}
                  color={selected ? colors.onPrimary : colors.muted}
                />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  intro: {
    ...typography.caption,
    lineHeight: 18,
  },
  list: {
    maxHeight: 380,
  },
  listContent: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  rowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxSelected: {
    borderColor: colors.primaryDim,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    ...typography.body,
    fontWeight: '600',
  },
  rowTitleSelected: {
    color: colors.primary,
  },
  rowMeta: {
    ...typography.caption,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 2,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
});
