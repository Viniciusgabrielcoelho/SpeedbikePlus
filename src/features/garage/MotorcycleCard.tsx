import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Card } from '../../components';
import type { GarageMotorcycle } from '../../store/useGarageStore';
import { colors, radius, spacing, typography } from '../../theme';

interface MotorcycleCardProps {
  motorcycle: GarageMotorcycle;
  onEdit: () => void;
  onDelete: () => void;
  onSetPrimary: () => void;
}

interface ActionButtonProps {
  icon: string;
  label: string;
  onPress: () => void;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}

function ActionButton({
  icon,
  label,
  onPress,
  tone = 'default',
  disabled = false,
}: ActionButtonProps) {
  const color = disabled
    ? colors.muted
    : tone === 'danger'
      ? colors.danger
      : colors.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.action,
        pressed && styles.pressed,
        disabled && styles.actionDisabled,
      ]}>
      <MaterialCommunityIcons name={icon} size={18} color={color} />
      <Text style={[styles.actionLabel, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function MotorcycleCard({
  motorcycle,
  onEdit,
  onDelete,
  onSetPrimary,
}: MotorcycleCardProps) {
  const subtitle = [
    `${motorcycle.brand} ${motorcycle.model}`,
    motorcycle.year ? String(motorcycle.year) : null,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <Card>
      <View style={styles.header}>
        <View
          style={[
            styles.iconWrap,
            motorcycle.isPrimary && styles.iconWrapPrimary,
          ]}>
          <MaterialCommunityIcons
            name="motorbike"
            size={26}
            color={motorcycle.isPrimary ? colors.primary : colors.muted}
          />
        </View>
        <View style={styles.info}>
          <Text style={styles.nickname} numberOfLines={1}>
            {motorcycle.nickname}
          </Text>
          <Text style={styles.model} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        {motorcycle.isPrimary ? (
          <Badge label="Principal" tone="success" />
        ) : null}
      </View>

      {motorcycle.plate ? (
        <View style={styles.metaRow}>
          <Badge label={`Placa ${motorcycle.plate}`} tone="neutral" />
        </View>
      ) : null}

      <View style={styles.actions}>
        <ActionButton
          icon={motorcycle.isPrimary ? 'star' : 'star-outline'}
          label={motorcycle.isPrimary ? 'Principal' : 'Tornar principal'}
          onPress={onSetPrimary}
          disabled={motorcycle.isPrimary}
        />
        <ActionButton icon="pencil-outline" label="Editar" onPress={onEdit} />
        <ActionButton
          icon="trash-can-outline"
          label="Excluir"
          tone="danger"
          onPress={onDelete}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapPrimary: {
    backgroundColor: colors.primaryMuted,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  nickname: {
    ...typography.subtitle,
  },
  model: {
    ...typography.caption,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  action: {
    flex: 1,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.sm,
  },
  actionDisabled: {
    opacity: 0.55,
  },
  actionLabel: {
    ...typography.caption,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
});
