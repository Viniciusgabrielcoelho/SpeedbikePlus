import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button, Card, Screen } from '../components';
import type { RootStackParamList } from '../navigation/types';
import { bleService } from '../services/ble';
import { useDeviceStore } from '../store/useDeviceStore';
import { useHistoryStore } from '../store/useHistoryStore';
import type { DeviceInfo } from '../types';
import { colors, radius, spacing, typography } from '../theme';
import { screenStyles } from './styles';

type Props = NativeStackScreenProps<RootStackParamList, 'DevicesModal'>;

type SignalTone = 'neutral' | 'success' | 'warning' | 'danger';

const SIGNAL_TONE_COLORS: Record<SignalTone, string> = {
  neutral: colors.muted,
  success: colors.primary,
  warning: colors.warning,
  danger: colors.danger,
};

/** Alturas das barras do medidor de sinal (fraca → forte). */
const SIGNAL_BAR_HEIGHTS = [5, 9, 13, 17];

function signalInfo(rssi?: number): { label: string; tone: SignalTone } {
  if (rssi === undefined) {
    return { label: 'Sinal desconhecido', tone: 'neutral' };
  }
  if (rssi >= -60) {
    return { label: 'Sinal forte', tone: 'success' };
  }
  if (rssi >= -80) {
    return { label: 'Sinal médio', tone: 'warning' };
  }
  return { label: 'Sinal fraco', tone: 'danger' };
}

function signalLevel(rssi?: number): number {
  if (rssi === undefined) {
    return 0;
  }
  if (rssi >= -60) {
    return 4;
  }
  if (rssi >= -70) {
    return 3;
  }
  if (rssi >= -80) {
    return 2;
  }
  return 1;
}

function SignalBars({ rssi, color }: { rssi?: number; color: string }) {
  const level = signalLevel(rssi);
  return (
    <View style={styles.signalBars}>
      {SIGNAL_BAR_HEIGHTS.map((height, index) => (
        <View
          key={`signal-${height}`}
          style={[
            styles.signalBar,
            {
              height,
              backgroundColor: index < level ? color : colors.border,
            },
          ]}
        />
      ))}
    </View>
  );
}

export function DevicesModal({ navigation }: Props) {
  const connectedDevice = useDeviceStore(state => state.device);
  const lastDevice = useDeviceStore(state => state.lastDevice);
  const setConnectedDevice = useDeviceStore(state => state.setConnectedDevice);
  const resetTelemetry = useDeviceStore(state => state.resetTelemetry);
  const addEntry = useHistoryStore(state => state.addEntry);

  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isConnected = Boolean(connectedDevice) && bleService.isConnected();

  const scan = useCallback(async () => {
    setScanning(true);
    setError(null);
    try {
      const found = await bleService.scan(2500);
      setDevices(found);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Falha ao buscar dispositivos.',
      );
    } finally {
      setScanning(false);
      setScanned(true);
    }
  }, []);

  useEffect(() => {
    void scan();
  }, [scan]);

  const connect = async (device: DeviceInfo) => {
    if (isConnected) {
      return;
    }
    setConnectingId(device.id);
    setError(null);
    try {
      const info = await bleService.connect(device.id);
      setConnectedDevice(info);
      addEntry({
        type: 'connection',
        title: 'Módulo conectado',
        description: info.name,
        deviceId: info.id,
      });
      navigation.goBack();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Falha ao conectar ao módulo.',
      );
    } finally {
      setConnectingId(null);
    }
  };

  const disconnect = async () => {
    try {
      await bleService.disconnect();
      setConnectedDevice(null);
      resetTelemetry();
      addEntry({ type: 'connection', title: 'Módulo desconectado' });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Falha ao desconectar.',
      );
    }
  };

  return (
    <Screen scroll edges={['bottom']}>
      <Card
        title="Conexão atual"
        subtitle={`Transporte: ${bleService.transportName}`}>
        {isConnected && connectedDevice ? (
          <>
            <View style={styles.connectedHeader}>
              <View
                style={[
                  styles.iconWrap,
                  styles.iconWrapActive,
                  styles.iconWrapLarge,
                ]}>
                <MaterialCommunityIcons
                  name="bluetooth-connect"
                  size={24}
                  color={colors.primary}
                />
                <View style={styles.liveDot} />
              </View>
              <View style={styles.deviceText}>
                <Text style={styles.overline}>Dispositivo conectado</Text>
                <Text style={styles.deviceName} numberOfLines={1}>
                  {connectedDevice.name}
                </Text>
                <Text style={styles.deviceId} numberOfLines={1}>
                  {connectedDevice.id}
                </Text>
              </View>
              <Badge label="Conectado" tone="success" />
            </View>

            <View style={styles.warningBox}>
              <MaterialCommunityIcons
                name="alert"
                size={18}
                color={colors.warning}
              />
              <Text style={styles.warningText}>
                Você já está conectado em um dispositivo SpeedBike. Desconecte-o
                para conectar em outro.
              </Text>
            </View>

            <Button
              label="Desconectar"
              variant="secondary"
              onPress={() => void disconnect()}
            />
          </>
        ) : (
          <View style={styles.idleRow}>
            <View style={styles.iconWrap}>
              <MaterialCommunityIcons
                name="bluetooth-off"
                size={22}
                color={colors.muted}
              />
            </View>
            <Text style={[screenStyles.muted, styles.idleText]}>
              {lastDevice
                ? `Último módulo: ${lastDevice.name} (${lastDevice.id}).`
                : 'Nenhum módulo conectado.'}{' '}
              Selecione um dispositivo abaixo para conectar.
            </Text>
          </View>
        )}
      </Card>

      <Card
        title="Módulos encontrados"
        subtitle="Busca por módulos SpeedBike próximos.">
        <Button
          label={scanning ? 'Buscando...' : 'Buscar módulos'}
          loading={scanning}
          onPress={() => void scan()}
        />

        {scanning && devices.length === 0 ? (
          <View style={styles.scanningRow}>
            <View style={styles.scanIcon}>
              <ActivityIndicator color={colors.primary} />
            </View>
            <Text style={[screenStyles.muted, styles.scanningText]}>
              Buscando dispositivos SpeedBike por perto...
            </Text>
          </View>
        ) : null}

        {!scanning && scanned && devices.length === 0 && !error ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <MaterialCommunityIcons
                name="bluetooth-off"
                size={26}
                color={colors.muted}
              />
            </View>
            <Text style={[screenStyles.muted, styles.emptyText]}>
              Nenhum módulo SpeedBike encontrado. Verifique se o Bluetooth está
              ligado e o módulo energizado.
            </Text>
          </View>
        ) : null}

        {devices.map(device => {
          const signal = signalInfo(device.rssi);
          const isCurrent = isConnected && connectedDevice?.id === device.id;
          const isConnecting = connectingId === device.id;
          const disabled = isConnected || connectingId !== null;

          return (
            <Pressable
              key={device.id}
              accessibilityRole="button"
              accessibilityLabel={`Conectar em ${device.name}`}
              disabled={disabled}
              onPress={() => void connect(device)}
              style={({ pressed }) => [
                styles.deviceRow,
                isCurrent && styles.deviceRowActive,
                pressed && !disabled ? styles.pressed : null,
                disabled && !isCurrent ? styles.disabled : null,
              ]}>
              <View
                style={[styles.iconWrap, isCurrent && styles.iconWrapActive]}>
                <MaterialCommunityIcons
                  name="motorbike"
                  size={22}
                  color={isCurrent ? colors.primary : colors.muted}
                />
              </View>
              <View style={styles.deviceText}>
                <View style={styles.deviceNameRow}>
                  <Text style={styles.deviceName} numberOfLines={1}>
                    {device.name}
                  </Text>
                  {isCurrent ? (
                    <Badge label="Conectado" tone="success" />
                  ) : null}
                </View>
                <Text style={styles.deviceId} numberOfLines={1}>
                  {device.id}
                </Text>
                <View style={styles.badgeRow}>
                  <View style={styles.signalWrap}>
                    <SignalBars
                      rssi={device.rssi}
                      color={SIGNAL_TONE_COLORS[signal.tone]}
                    />
                  </View>
                  <Badge label={signal.label} tone={signal.tone} />
                  {device.rssi !== undefined ? (
                    <Badge label={`${device.rssi} dBm`} />
                  ) : null}
                  {device.firmwareVersion ? (
                    <Badge label={`fw ${device.firmwareVersion}`} />
                  ) : null}
                </View>
              </View>
              {isConnecting ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <View style={styles.chevronWrap}>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={20}
                    color={colors.muted}
                  />
                </View>
              )}
            </Pressable>
          );
        })}
      </Card>

      {error ? (
        <Card title="Sem comunicação com o módulo" style={styles.errorCard}>
          <View style={styles.errorRow}>
            <View style={styles.errorIcon}>
              <MaterialCommunityIcons
                name="alert"
                size={18}
                color={colors.danger}
              />
            </View>
            <Text style={[screenStyles.error, styles.errorText]}>{error}</Text>
          </View>
          <Button
            label="Tentar novamente"
            variant="secondary"
            onPress={() => void scan()}
          />
        </Card>
      ) : null}

      <Text style={screenStyles.note}>
        A busca mostra módulos anunciando "SPEEDBIKE" ou o serviço 0xFFF0. O
        protocolo do módulo foi capturado do app oficial e está documentado em
        docs/PROTOCOL.md.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  connectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  idleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  idleText: {
    flex: 1,
    lineHeight: 20,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  iconWrapLarge: {
    width: 52,
    height: 52,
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
  deviceText: {
    flex: 1,
    gap: 2,
  },
  deviceNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  deviceName: {
    ...typography.body,
    fontWeight: '600',
    flexShrink: 1,
  },
  deviceId: {
    ...typography.caption,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  overline: {
    ...typography.overline,
    fontSize: 9,
    letterSpacing: 1.4,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningMuted,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.warning,
    padding: spacing.md,
  },
  warningText: {
    ...typography.caption,
    flex: 1,
    lineHeight: 18,
  },
  scanningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  scanIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanningText: {
    flex: 1,
    fontSize: 13,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 19,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  deviceRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.995 }],
  },
  disabled: {
    opacity: 0.5,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  signalWrap: {
    height: 18,
    justifyContent: 'flex-end',
    marginRight: 2,
  },
  signalBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  signalBar: {
    width: 3,
    borderRadius: 1,
  },
  chevronWrap: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorCard: {
    borderColor: colors.danger,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    flex: 1,
  },
});
