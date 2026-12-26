import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button, Card } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import type { DeviceInfo } from '../../types';
import { formatDateTime } from './format';

interface ConnectionCardProps {
  connected: boolean;
  connecting: boolean;
  device: DeviceInfo | null;
  lastDevice: DeviceInfo | null;
  lastConnectedAt: string | null;
  lastResponse: string | null;
  error: string | null;
  transportName: string;
  onConnect: () => void;
  onConnectOther: () => void;
  onDisconnect: () => void;
  onPing: () => void;
  onModuleAuth?: () => void;
}

interface InfoItem {
  icon: string;
  label: string;
  value: string;
}

function InfoLine({ icon, label, value, last }: InfoItem & { last?: boolean }) {
  return (
    <View style={[styles.infoLine, last && styles.infoLineLast]}>
      <MaterialCommunityIcons name={icon} size={14} color={colors.muted} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export function ConnectionCard({
  connected,
  connecting,
  device,
  lastDevice,
  lastConnectedAt,
  lastResponse,
  error,
  transportName,
  onConnect,
  onConnectOther,
  onDisconnect,
  onPing,
  onModuleAuth,
}: ConnectionCardProps) {
  const status = connected
    ? { label: 'Conectado', tone: 'success' as const }
    : connecting
      ? { label: 'Conectando...', tone: 'warning' as const }
      : { label: 'Desconectado', tone: 'neutral' as const };

  const infos: InfoItem[] =
    connected && device
      ? [
          { icon: 'identifier', label: 'ID', value: device.id },
          ...(device.firmwareVersion
            ? [
                {
                  icon: 'chip',
                  label: 'Firmware',
                  value: device.firmwareVersion,
                },
              ]
            : []),
          ...(device.rssi !== undefined
            ? [
                {
                  icon: 'signal',
                  label: 'Sinal',
                  value: `${device.rssi} dBm`,
                },
              ]
            : []),
        ]
      : [
          {
            icon: 'history',
            label: 'Última conexão',
            value: formatDateTime(lastConnectedAt),
          },
          ...(lastDevice
            ? [
                {
                  icon: 'identifier',
                  label: 'Último ID',
                  value: lastDevice.id,
                },
              ]
            : []),
        ];

  return (
    <Card
      title="Conexão com o módulo"
      subtitle={`Transporte: ${transportName}`}>
      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusIcon,
            connected && styles.statusIconActive,
          ]}>
          <MaterialCommunityIcons
            name={connected ? 'bluetooth' : 'bluetooth-off'}
            size={24}
            color={connected ? colors.primary : colors.muted}
          />
          {connected ? <View style={styles.liveDot} /> : null}
        </View>
        <View style={styles.statusText}>
          <Text style={styles.statusOverline}>Módulo SpeedBike</Text>
          <Text style={styles.deviceName} numberOfLines={1}>
            {connected && device
              ? device.name
              : lastDevice?.name ?? 'Nenhum módulo conhecido'}
          </Text>
        </View>
        <Badge label={status.label} tone={status.tone} />
      </View>

      <View style={styles.specs}>
        {infos.map((info, index) => (
          <InfoLine
            key={info.label}
            {...info}
            last={index === infos.length - 1}
          />
        ))}
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <MaterialCommunityIcons
            name="alert-circle-outline"
            size={16}
            color={colors.danger}
          />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {connected ? (
        <>
          <Button
            label="Desconectar"
            variant="secondary"
            onPress={onDisconnect}
          />
          <Button
            label="Conectar a outro dispositivo"
            variant="ghost"
            onPress={onConnectOther}
          />
          <Button
            label="Testar comunicação (ping)"
            variant="ghost"
            onPress={onPing}
          />
          {onModuleAuth ? (
            <Button
              label="Senha do módulo"
              variant="ghost"
              onPress={onModuleAuth}
            />
          ) : null}
          {lastResponse ? (
            <View style={styles.responseBox}>
              <View style={styles.responseHeader}>
                <View style={styles.responseDot} />
                <Text style={styles.responseLabel}>Resposta do módulo</Text>
              </View>
              <Text style={styles.response}>{lastResponse}</Text>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <Button label="Conectar" loading={connecting} onPress={onConnect} />
          <Button
            label="Conectar a outro dispositivo"
            variant="ghost"
            onPress={onConnectOther}
          />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIconActive: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  liveDot: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  statusText: {
    flex: 1,
    gap: 2,
  },
  statusOverline: {
    ...typography.overline,
    fontSize: 9,
    letterSpacing: 1.4,
  },
  deviceName: {
    ...typography.subtitle,
    fontSize: 17,
  },
  specs: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
  },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  infoLineLast: {
    borderBottomWidth: 0,
  },
  infoLabel: {
    ...typography.caption,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  infoValue: {
    ...typography.caption,
    color: colors.text,
    flex: 1,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerMuted,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
    padding: spacing.sm,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
    lineHeight: 16,
  },
  responseBox: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: 4,
  },
  responseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  responseDot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  responseLabel: {
    ...typography.overline,
    fontSize: 9,
    letterSpacing: 1.2,
  },
  response: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    lineHeight: 17,
  },
});
