import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Card } from '../../components';
import { useSettingsStore, type ButtonFunction } from '../../store/useSettingsStore';
import { colors, spacing, typography } from '../../theme';
import { OptionChips, type ChipOption } from './OptionChips';

const FUNCTION_OPTIONS: ReadonlyArray<ChipOption<ButtonFunction>> = [
  { value: 'mapToggle', label: 'Alternar mapa' },
  { value: 'twoStep', label: 'Two Step' },
  { value: 'pitLimiter', label: 'Limitador de box' },
  { value: 'none', label: 'Nenhuma' },
];

interface GroupProps {
  index: string;
  title: string;
  children: React.ReactNode;
}

function MappingGroup({ index, title, children }: GroupProps) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHeader}>
        <Text style={styles.groupIndex}>{index}</Text>
        <Text style={styles.groupLabel}>{title}</Text>
        <View style={styles.groupRule} />
      </View>
      {children}
    </View>
  );
}

export function ButtonMappingCard() {
  const mapping = useSettingsStore(state => state.buttonMapping);
  const setButtonFunction = useSettingsStore(state => state.setButtonFunction);

  const duplicate =
    mapping.button1 === mapping.button2 && mapping.button1 !== 'none';

  return (
    <Card
      title="Configurar botão"
      subtitle="Escolha o que cada botão físico do módulo executa.">
      <MappingGroup index="01" title="Botão 1">
        <OptionChips
          options={FUNCTION_OPTIONS}
          value={mapping.button1}
          onChange={fn => setButtonFunction('button1', fn)}
        />
      </MappingGroup>
      <MappingGroup index="02" title="Botão 2">
        <OptionChips
          options={FUNCTION_OPTIONS}
          value={mapping.button2}
          onChange={fn => setButtonFunction('button2', fn)}
        />
      </MappingGroup>
      {duplicate ? (
        <View style={styles.warningRow}>
          <MaterialCommunityIcons
            name="alert-outline"
            size={16}
            color={colors.warning}
          />
          <Text style={styles.warning}>
            Os dois botões estão com a mesma função. Escolha funções diferentes
            para aproveitar os dois botões.
          </Text>
        </View>
      ) : null}
      <View style={styles.noteRow}>
        <MaterialCommunityIcons
          name="information-outline"
          size={16}
          color={colors.muted}
        />
        <Text style={styles.note}>
          Mapeamento salvo no app; ainda não enviado ao módulo. O botão executa a ação
          mesmo com o aplicativo fechado.
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: spacing.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  groupIndex: {
    ...typography.overline,
    fontSize: 10,
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  groupLabel: {
    ...typography.overline,
    fontSize: 10,
    color: colors.muted,
  },
  groupRule: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.warningMuted,
  },
  warning: {
    ...typography.caption,
    flex: 1,
    color: colors.warning,
    lineHeight: 16,
    fontWeight: '600',
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  note: {
    ...typography.caption,
    flex: 1,
    lineHeight: 16,
  },
});
