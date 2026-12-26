import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button } from '../../components';
import { useSecurityStore } from '../../store/useSecurityStore';
import { colors, radius, spacing, typography } from '../../theme';

interface SecurityBannerProps {
  onUnlock: () => void;
}

/** Banner exibido no painel quando o veículo está bloqueado pelo PIN. */
export function SecurityBanner({ onUnlock }: SecurityBannerProps) {
  const locked = useSecurityStore(state => state.locked);

  if (!locked) {
    return null;
  }

  return (
    <View style={styles.banner}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name="lock" size={22} color={colors.danger} />
        </View>
        <View style={styles.textWrap}>
          <Text style={styles.overline}>Segurança</Text>
          <Text style={styles.title}>Veículo Bloqueado</Text>
          <Text style={styles.text}>
            Desbloqueie com seu PIN para liberar os ajustes do módulo.
          </Text>
        </View>
      </View>
      <Button label="Desbloquear agora" variant="danger" onPress={onUnlock} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.dangerMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
    borderLeftWidth: 3,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.dangerMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  overline: {
    ...typography.overline,
    fontSize: 9,
    letterSpacing: 1.6,
    color: colors.danger,
  },
  title: {
    ...typography.subtitle,
    color: colors.danger,
  },
  text: {
    ...typography.caption,
    lineHeight: 16,
  },
});
