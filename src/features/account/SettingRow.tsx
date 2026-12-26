import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, radius, spacing, typography } from '../../theme';

interface SettingRowProps {
  icon: string;
  title: string;
  description?: string;
  right?: ReactNode;
  onPress?: () => void;
  tone?: 'default' | 'danger';
  last?: boolean;
}

/**
 * Linha de ajuste reutilizada nas telas de conta.
 * Com onPress vira um botão; com right (ex.: Switch) exibe o controle à direita.
 */
export function SettingRow({
  icon,
  title,
  description,
  right,
  onPress,
  tone = 'default',
  last = false,
}: SettingRowProps) {
  const isDanger = tone === 'danger';

  const content = (
    <View style={[styles.row, !last && styles.divider]}>
      <View style={[styles.iconWrap, isDanger && styles.iconWrapDanger]}>
        <MaterialCommunityIcons
          name={icon}
          size={20}
          color={isDanger ? colors.danger : colors.primary}
        />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, isDanger && styles.titleDanger]}>
          {title}
        </Text>
        {description ? (
          <Text style={styles.description}>{description}</Text>
        ) : null}
      </View>
      {right ??
        (onPress ? (
          <MaterialCommunityIcons
            name="chevron-right"
            size={22}
            color={colors.muted}
          />
        ) : null)}
    </View>
  );

  if (!onPress) {
    return content;
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => (pressed ? styles.pressed : null)}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pressed: {
    opacity: 0.7,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
  },
  iconWrapDanger: {
    backgroundColor: colors.dangerMuted,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.body,
    fontWeight: '600',
  },
  titleDanger: {
    color: colors.danger,
  },
  description: {
    ...typography.caption,
    lineHeight: 17,
  },
});
