import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Badge, Button, Card, ModalSheet } from '../../components';
import { useSecurityStore } from '../../store/useSecurityStore';
import { colors, spacing, typography } from '../../theme';
import { LockOverlay } from './LockOverlay';

export function VehicleLockCard() {
  const locked = useSecurityStore(state => state.locked);
  const lock = useSecurityStore(state => state.lock);

  const [confirmVisible, setConfirmVisible] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  const confirmLock = () => {
    setConfirmVisible(false);
    setBlocking(true);
    timer.current = setTimeout(() => {
      lock();
      setBlocking(false);
    }, 1600);
  };

  const handleToggle = (next: boolean) => {
    if (blocking) {
      return;
    }
    if (next) {
      setConfirmVisible(true);
    } else {
      setOverlayVisible(true);
    }
  };

  return (
    <>
      <Card title="Segurança do veículo">
        <View style={styles.row}>
          <View style={styles.textCol}>
            <Text style={styles.label}>Bloqueio do veículo</Text>
            <Text style={styles.caption}>
              Ative essa função para impedir o funcionamento da sua moto: o
              módulo corta a ignição até o desbloqueio com a senha.
            </Text>
          </View>
          <Switch
            value={locked}
            disabled={blocking}
            onValueChange={handleToggle}
            trackColor={{ false: colors.border, true: colors.dangerMuted }}
            thumbColor={locked ? colors.danger : colors.muted}
          />
        </View>

        {blocking ? (
          <View style={styles.statusRow}>
            <ActivityIndicator color={colors.warning} />
            <Text style={styles.warning}>Bloqueando...</Text>
          </View>
        ) : null}

        {locked && !blocking ? (
          <>
            <View style={styles.statusRow}>
              <Badge label="Veículo Bloqueado" tone="danger" />
            </View>
            <Text style={styles.lockedText}>Seu veículo está bloqueado.</Text>
            <Button
              label="Desbloquear veículo"
              variant="danger"
              onPress={() => setOverlayVisible(true)}
            />
          </>
        ) : null}

        {!locked && !blocking ? (
          <Text style={styles.caption}>Seu veículo está desbloqueado.</Text>
        ) : null}

        <Text style={styles.warningNote}>
          Caso seu dispositivo fique sem bateria, você não poderá realizar o
          desbloqueio. Mantenha a bateria da moto carregada e recarregue o
          módulo antes de ativar o bloqueio.
        </Text>
      </Card>

      <ModalSheet
        visible={confirmVisible}
        onClose={() => setConfirmVisible(false)}
        title="Bloquear veículo">
        <Text style={styles.body}>
          Para segurança, o bloqueio do módulo deve ser realizado com a moto
          parada. Deseja continuar mesmo assim?
        </Text>
        <Button label="Sim, bloquear" variant="danger" onPress={confirmLock} />
        <Button
          label="Cancelar"
          variant="ghost"
          onPress={() => setConfirmVisible(false)}
        />
      </ModalSheet>

      <LockOverlay
        visible={overlayVisible}
        onClose={() => setOverlayVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...typography.body,
    fontWeight: '600',
  },
  caption: {
    ...typography.caption,
    lineHeight: 16,
  },
  body: {
    ...typography.body,
    lineHeight: 22,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  warning: {
    ...typography.body,
    color: colors.warning,
  },
  lockedText: {
    ...typography.body,
    color: colors.danger,
    fontWeight: '600',
  },
  warningNote: {
    ...typography.caption,
    color: colors.warning,
    lineHeight: 16,
  },
});
