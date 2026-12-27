import React from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';

export type PermissionStatus = 'granted' | 'denied';

export interface PermissionInfo {
  id: string;
  title: string;
  icon: string;
  status: PermissionStatus;
  description: string;
  blockedMessage: string;
}

function openSettingsAlert(permission: PermissionInfo): void {
  const granted = permission.status === 'granted';
  Alert.alert(
    `Permissão de ${permission.title.toLowerCase()}`,
    granted ? permission.description : permission.blockedMessage,
    [
      { text: 'Agora não', style: 'cancel' },
      {
        text: 'Abrir configurações',
        onPress: () => {
          Linking.openSettings().catch(() => {
            Alert.alert(
              'Não foi possível abrir',
              'Abra as configurações do aparelho manualmente e revise as permissões do Speedbike+.',
            );
          });
        },
      },
    ],
  );
}

interface PermissionCardProps {
  permission: PermissionInfo;
}

export function PermissionCard({ permission }: PermissionCardProps) {
  const granted = permission.status === 'granted';

  return (
    <View
      style={[
        styles.card,
        { borderLeftColor: granted ? colors.success : colors.danger },
      ]}>
      <View style={styles.header}>
        <View
          style={[
            styles.iconWrap,
            {
              backgroundColor: granted
                ? colors.successMuted
                : colors.dangerMuted,
            },
          ]}>
          <MaterialCommunityIcons
            name={permission.icon}
            size={20}
            color={granted ? colors.success : colors.danger}
          />
        </View>
        <View style={styles.titleWrap}>
          <Text style={styles.title}>{permission.title}</Text>
          <Text style={styles.description}>
            {granted ? permission.description : permission.blockedMessage}
          </Text>
        </View>
        <Badge
          label={granted ? 'Permitido' : 'Bloqueado'}
          tone={granted ? 'success' : 'danger'}
        />
      </View>
      <Button
        label="Abrir configurações"
        variant="ghost"
        onPress={() => openSettingsAlert(permission)}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderLeftWidth: 2,
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.body,
    fontWeight: '600',
    lineHeight: 18,
  },
  description: {
    ...typography.caption,
    lineHeight: 16,
  },
  button: {
    alignSelf: 'flex-start',
    minHeight: 40,
    paddingHorizontal: spacing.md,
  },
});
