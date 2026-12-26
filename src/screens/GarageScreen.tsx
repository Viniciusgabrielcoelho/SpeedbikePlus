import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button, Card, ModalSheet, Screen } from '../components';
import { MotorcycleCard } from '../features/garage/MotorcycleCard';
import {
  MotorcycleForm,
  type MotorcycleFormValues,
} from '../features/garage/MotorcycleForm';
import {
  useGarageStore,
  type GarageMotorcycle,
} from '../store/useGarageStore';
import { colors, radius, spacing, typography } from '../theme';
import { screenStyles } from './styles';

type EditorState =
  | { mode: 'create' }
  | { mode: 'edit'; id: string }
  | null;

export function GarageScreen() {
  const motorcycles = useGarageStore(state => state.motorcycles);
  const addMotorcycle = useGarageStore(state => state.addMotorcycle);
  const updateMotorcycle = useGarageStore(state => state.updateMotorcycle);
  const removeMotorcycle = useGarageStore(state => state.removeMotorcycle);
  const setPrimary = useGarageStore(state => state.setPrimary);

  const [editor, setEditor] = useState<EditorState>(null);

  const editingMotorcycle: GarageMotorcycle | null =
    editor?.mode === 'edit'
      ? motorcycles.find(motorcycle => motorcycle.id === editor.id) ?? null
      : null;

  const openCreate = () => setEditor({ mode: 'create' });
  const openEdit = (motorcycle: GarageMotorcycle) =>
    setEditor({ mode: 'edit', id: motorcycle.id });
  const closeEditor = () => setEditor(null);

  const handleSubmit = (values: MotorcycleFormValues) => {
    if (editor?.mode === 'edit') {
      updateMotorcycle(editor.id, values);
    } else {
      addMotorcycle(values);
    }
    closeEditor();
  };

  const confirmDelete = (motorcycle: GarageMotorcycle) => {
    Alert.alert(
      'Excluir moto',
      `Remover "${motorcycle.nickname}" da garagem? Essa ação não pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => removeMotorcycle(motorcycle.id),
        },
      ],
    );
  };

  const modalTitle =
    editor?.mode === 'edit' ? 'Editar moto' : 'Adicionar moto';

  return (
    <Screen scroll>
      <View style={screenStyles.rowBetween}>
        <View style={styles.headerText}>
          <Text style={screenStyles.title}>Garagem</Text>
          <Text style={screenStyles.subtitle}>
            Suas motos neste dispositivo.
          </Text>
        </View>
        {motorcycles.length > 0 ? (
          <Button label="Adicionar" variant="ghost" onPress={openCreate} />
        ) : null}
      </View>

      {motorcycles.length === 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Adicionar moto"
          onPress={openCreate}
          style={({ pressed }) => pressed && styles.pressed}>
          <Card>
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <MaterialCommunityIcons
                  name="motorbike"
                  size={42}
                  color={colors.primary}
                />
              </View>
              <Text style={styles.emptyTitle}>
                Clique para adicionar a moto
              </Text>
              <Text style={styles.emptyText}>
                Cadastre sua moto para associar mapas, histórico e manutenções a
                ela.
              </Text>
            </View>
          </Card>
        </Pressable>
      ) : (
        <>
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Minhas motos</Text>
            <Badge
              label={`${motorcycles.length} cadastrada${
                motorcycles.length > 1 ? 's' : ''
              }`}
              tone="neutral"
            />
          </View>
          {motorcycles.map(motorcycle => (
            <MotorcycleCard
              key={motorcycle.id}
              motorcycle={motorcycle}
              onEdit={() => openEdit(motorcycle)}
              onDelete={() => confirmDelete(motorcycle)}
              onSetPrimary={() => setPrimary(motorcycle.id)}
            />
          ))}
        </>
      )}

      <Text style={screenStyles.note}>
        A garagem fica salva neste dispositivo. A moto marcada como principal é
        usada como padrão na manutenção.
      </Text>

      <ModalSheet
        visible={editor !== null}
        onClose={closeEditor}
        title={modalTitle}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={styles.formScroll}
          contentContainerStyle={styles.formContent}>
          {editor ? (
            <MotorcycleForm
              key={editingMotorcycle?.id ?? 'new'}
              initial={editingMotorcycle}
              onSubmit={handleSubmit}
              onCancel={closeEditor}
            />
          ) : null}
        </ScrollView>
      </ModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  listTitle: {
    ...typography.subtitle,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    ...typography.subtitle,
    textAlign: 'center',
  },
  emptyText: {
    ...typography.caption,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  formScroll: {
    flexShrink: 1,
  },
  formContent: {
    paddingBottom: spacing.sm,
  },
  pressed: {
    opacity: 0.8,
  },
});
