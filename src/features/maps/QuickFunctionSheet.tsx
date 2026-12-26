import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, ModalSheet } from '../../components';
import type { MapMode } from '../../store/useMapsStore';
import { colors, radius, spacing, typography } from '../../theme';
import type { TwoStepSettings } from '../../types';
import type { QuickFunctionType } from './mapMath';

interface QuickFunctionSheetProps {
  visible: boolean;
  onClose: () => void;
  mode: MapMode;
  rpmBands: number[];
  activeRpmIndex: number;
  rpmMax: number;
  twoStep: TwoStepSettings;
  onApply: (type: QuickFunctionType) => void;
}

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface Option {
  type: QuickFunctionType;
  icon: IconName;
  title: string;
  description: string;
  disabled?: boolean;
}

export function QuickFunctionSheet({
  visible,
  onClose,
  mode,
  rpmBands,
  activeRpmIndex,
  rpmMax,
  twoStep,
  onApply,
}: QuickFunctionSheetProps) {
  const [selected, setSelected] = useState<QuickFunctionType>('rpmLimit');
  const activeRpm = rpmBands[activeRpmIndex];

  useEffect(() => {
    if (visible) {
      setSelected('rpmLimit');
    }
  }, [visible]);

  const options: Option[] = [
    {
      type: 'rpmLimit',
      icon: 'speedometer',
      title: 'Aplicar RPM máximo',
      description:
        mode === 'injection'
          ? `Zera as células acima de ${rpmMax} RPM (corte de giro).`
          : `Zera o avanço de ignição acima de ${rpmMax} RPM.`,
    },
    {
      type: 'twoStep',
      icon: 'rocket-launch',
      title: 'Two Step',
      description: twoStep.enabled
        ? mode === 'injection'
          ? `Corta a injeção a partir de ${twoStep.rpm} RPM (largada).`
          : `Aplica retardo de 15° a partir de ${twoStep.rpm} RPM (largada).`
        : 'Ative o two-step em Configurações para usar esta função.',
      disabled: !twoStep.enabled,
    },
    {
      type: 'lambdaOff',
      icon: 'molecule',
      title: 'Desligar sonda na faixa',
      description:
        mode === 'injection'
          ? `Enriquece apenas a faixa de ${
              activeRpm ?? '—'
            } RPM selecionada (+8 %).`
          : `Adianta 3° apenas a faixa de ${activeRpm ?? '—'} RPM selecionada.`,
    },
  ];

  const selectedOption = options.find(option => option.type === selected);
  const canApply = Boolean(selectedOption) && !selectedOption?.disabled;

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Aplicar função no mapa">
      <View style={styles.context}>
        <View style={styles.contextChip}>
          <MaterialCommunityIcons
            name={mode === 'injection' ? 'fuel' : 'flash'}
            size={12}
            color={colors.primary}
          />
          <Text style={styles.contextText}>
            {mode === 'injection' ? 'Injeção' : 'Ignição'}
          </Text>
        </View>
        <View style={styles.contextChip}>
          <MaterialCommunityIcons
            name="speedometer"
            size={12}
            color={colors.muted}
          />
          <Text style={styles.contextText}>
            Faixa {activeRpm ?? '—'} RPM
          </Text>
        </View>
      </View>

      <Text style={styles.intro}>
        {`A função é aplicada ao mapa em edição (${
          mode === 'injection' ? 'injeção' : 'ignição'
        }) e pode ser desfeita apenas restaurando um backup manual.`}
      </Text>

      <View style={styles.optionList}>
        {options.map(option => {
          const isSelected = option.type === selected;
          return (
            <Pressable
              key={option.type}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected, disabled: option.disabled }}
              disabled={option.disabled}
              onPress={() => setSelected(option.type)}
              style={[
                styles.option,
                isSelected && styles.optionSelected,
                option.disabled && styles.optionDisabled,
              ]}>
              <View
                style={[
                  styles.optionIcon,
                  isSelected && styles.optionIconSelected,
                ]}>
                <MaterialCommunityIcons
                  name={option.icon}
                  size={18}
                  color={
                    option.disabled
                      ? colors.muted
                      : isSelected
                        ? colors.primary
                        : colors.text
                  }
                />
              </View>
              <View style={styles.optionText}>
                <Text
                  style={[
                    styles.optionTitle,
                    isSelected && styles.optionTitleSelected,
                  ]}>
                  {option.title}
                </Text>
                <Text style={styles.optionDescription}>
                  {option.description}
                </Text>
              </View>
              <MaterialCommunityIcons
                name={isSelected ? 'radiobox-marked' : 'radiobox-blank'}
                size={18}
                color={
                  option.disabled
                    ? colors.muted
                    : isSelected
                      ? colors.primary
                      : colors.muted
                }
              />
            </Pressable>
          );
        })}
      </View>

      <View style={styles.actions}>
        <Button
          label="Cancelar"
          variant="secondary"
          onPress={onClose}
          style={styles.action}
        />
        <Button
          label="Aplicar"
          disabled={!canApply}
          onPress={() => {
            onApply(selected);
            onClose();
          }}
          style={styles.action}
        />
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  context: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  contextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  contextText: {
    ...typography.caption,
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  intro: {
    ...typography.caption,
    lineHeight: 18,
  },
  optionList: {
    gap: spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  optionDisabled: {
    opacity: 0.55,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionIconSelected: {
    borderColor: colors.primaryDim,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    ...typography.body,
    fontWeight: '600',
  },
  optionTitleSelected: {
    color: colors.primary,
  },
  optionDescription: {
    ...typography.caption,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
