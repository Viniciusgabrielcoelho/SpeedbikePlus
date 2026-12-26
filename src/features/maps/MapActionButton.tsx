import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';

export type MapActionTone = 'default' | 'primary' | 'danger';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface MapActionButtonProps {
  icon: IconName;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  tone?: MapActionTone;
}

const tonePalette: Record<
  MapActionTone,
  { icon: string; iconBackground: string; border: string }
> = {
  default: {
    icon: colors.text,
    iconBackground: colors.surface,
    border: colors.border,
  },
  primary: {
    icon: colors.primary,
    iconBackground: colors.primaryMuted,
    border: colors.primaryDim,
  },
  danger: {
    icon: colors.danger,
    iconBackground: colors.dangerMuted,
    border: colors.border,
  },
};

/** Botão compacto com ícone usado na toolbar do mapa e nas folhas de ação. */
export function MapActionButton({
  icon,
  label,
  onPress,
  disabled = false,
  tone = 'default',
}: MapActionButtonProps) {
  const palette = tonePalette[tone];
  const iconColor = disabled
    ? colors.muted
    : tone === 'default'
      ? colors.text
      : palette.icon;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { borderColor: disabled ? colors.border : palette.border },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <View
        style={[
          styles.iconBox,
          {
            backgroundColor: disabled ? colors.surface : palette.iconBackground,
          },
        ]}>
        <MaterialCommunityIcons name={icon} size={18} color={iconColor} />
      </View>
      <Text
        style={[styles.label, { color: disabled ? colors.muted : iconColor }]}
        numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    minWidth: 96,
    minHeight: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  iconBox: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
});
