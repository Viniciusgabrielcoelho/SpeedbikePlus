import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Screen, StatTile } from '../components';
import {
  BatteryWidget,
  ConnectionCard,
  GearShiftCard,
  MetricBar,
  ModulePasswordModal,
  PermissionCard,
  RpmGauge,
  SecurityBanner,
  batteryHealth,
  batteryStatTone,
  moduleBatteryPercent,
  useBleSession,
  usePermissions,
  voltageToPercent,
} from '../features/dashboard';
import type { RootStackParamList } from '../navigation/types';
import { probeRatio, probeToLambda } from '../features/dashboard/afr';
import { useMapsStore } from '../store/useMapsStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { colors, radius, spacing, typography } from '../theme';
import { screenStyles } from './styles';

/** Rótulo de seção com filete: separa blocos do painel sem pesar. */
function SectionLabel({ label }: { label: string }) {
  return (
    <View style={styles.sectionLabelRow}>
      <Text style={styles.sectionLabel}>{label}</Text>
      <View style={styles.sectionRule} />
    </View>
  );
}

export function DashboardScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    connected,
    connecting,
    device,
    lastDevice,
    lastConnectedAt,
    telemetry,
    error,
    lastResponse,
    transportName,
    moduleAuthRequired,
    authenticatingModule,
    connectLast,
    disconnect,
    ping,
    submitModulePassword,
    dismissModuleAuth,
    requestModuleAuth,
  } = useBleSession();

  const settings = useSettingsStore(state => state.settings);
  const permissions = usePermissions();

  const activeMapId = useMapsStore(state => state.activeMapId);
  const originalMap = useMapsStore(state => state.originalMap);
  const map1 = useMapsStore(state => state.map1);
  const map2 = useMapsStore(state => state.map2);
  const privateMaps = useMapsStore(state => state.privateMaps);

  const activeMap = [originalMap, map1, map2, ...privateMaps].find(
    map => map?.id === activeMapId,
  );

  const hasBatteryReading = connected && telemetry.battery > 0;
  const bikeBattery = voltageToPercent(telemetry.battery);
  const moduleBattery = moduleBatteryPercent(telemetry.battery);
  const health = batteryHealth(telemetry.battery);
  const moving = connected && (telemetry.rpm > 0 || telemetry.speed > 0);

  const temperatureTone =
    telemetry.temperature >= 105
      ? 'danger'
      : telemetry.temperature >= 95
        ? 'warning'
        : 'default';

  const openDevices = () => navigation.navigate('DevicesModal');

  const handleConnect = () => {
    if (lastDevice) {
      void connectLast();
    } else {
      openDevices();
    }
  };

  return (
    <Screen scroll>
      <View style={screenStyles.rowBetween}>
        <View style={styles.heroTextWrap}>
          <Text style={styles.heroKicker}>Cockpit</Text>
          <Text style={screenStyles.title}>Painel</Text>
          <Text style={screenStyles.subtitle}>Telemetria em tempo real</Text>
        </View>
        <Badge
          label={
            connected
              ? 'Conectado'
              : connecting
                ? 'Conectando...'
                : 'Desconectado'
          }
          tone={connected ? 'success' : connecting ? 'warning' : 'neutral'}
        />
      </View>

      <SecurityBanner onUnlock={() => navigation.navigate('PasswordModal')} />

      <ConnectionCard
        connected={connected}
        connecting={connecting}
        device={device}
        lastDevice={lastDevice}
        lastConnectedAt={lastConnectedAt}
        lastResponse={lastResponse}
        error={error}
        transportName={transportName}
        onConnect={handleConnect}
        onConnectOther={openDevices}
        onDisconnect={() => void disconnect()}
        onPing={() => void ping()}
        onModuleAuth={requestModuleAuth}
      />

      <Card
        title="Telemetria ao vivo"
        subtitle={
          connected
            ? 'Dados recebidos do módulo.'
            : 'Conecte o módulo para receber dados.'
        }>
        <View style={styles.gaugeWrap}>
          <RpmGauge
            rpm={telemetry.rpm}
            maxRpm={settings.rpmMax}
            shiftRpm={settings.gearShiftRpm}
            active={connected}
          />
        </View>

        <View style={styles.badges}>
          <Badge
            label={moving ? 'Moto em movimento' : 'Moto parada'}
            tone={moving ? 'success' : 'neutral'}
          />
          {connected && telemetry.temperature >= 100 ? (
            <Badge label="Motor quente" tone="warning" />
          ) : null}
          {!connected ? <Badge label="Aguardando conexão" /> : null}
        </View>

        {connected ? (
          <>
            <View style={styles.divider} />
            <View style={styles.metricsPanel}>
              {telemetry.injection !== undefined ? (
                <MetricBar
                  label="Injeção"
                  value={`${telemetry.injection.toFixed(2)} ms`}
                  ratio={Math.min(1, telemetry.injection / 10)}
                />
              ) : null}
              {telemetry.tps !== undefined ? (
                <MetricBar
                  label="TPS"
                  value={`${Math.round(telemetry.tps)} %`}
                  ratio={telemetry.tps / 100}
                />
              ) : null}
              {telemetry.probe !== undefined ? (
                <MetricBar
                  label="Sonda (λ)"
                  value={probeToLambda(telemetry.probe).toFixed(2)}
                  ratio={probeRatio(telemetry.probe)}
                  tone={
                    probeToLambda(telemetry.probe) > 1.05
                      ? 'warning'
                      : 'primary'
                  }
                />
              ) : null}
              {hasBatteryReading ? (
                <MetricBar
                  label="Tensão"
                  value={`${telemetry.battery.toFixed(1)} V`}
                  ratio={(telemetry.battery - 10) / 5}
                  tone={batteryStatTone(health)}
                />
              ) : null}
            </View>
          </>
        ) : null}

        <View style={styles.divider} />

        <View style={styles.tileGrid}>
          <StatTile
            label="Velocidade"
            value="--"
            unit="km/h"
            hint="sem sensor"
          />
          <StatTile
            label="Temperatura"
            value={connected && telemetry.temperature > 0 ? Math.round(telemetry.temperature) : '--'}
            unit="°C"
            hint={connected && telemetry.temperature > 0 ? 'motor' : 'sem leitura'}
            tone={connected && telemetry.temperature > 0 ? temperatureTone : 'default'}
          />
          <StatTile
            label="Bateria da moto"
            value={hasBatteryReading ? `${bikeBattery}%` : '--'}
            hint={
              hasBatteryReading
                ? `${telemetry.battery.toFixed(1)} V`
                : 'sem leitura'
            }
            tone={hasBatteryReading ? batteryStatTone(health) : 'default'}
          />
          <StatTile
            label="Bateria do módulo"
            value={hasBatteryReading ? `${moduleBattery}%` : '--'}
            hint="alimentado pela moto"
          />
          <StatTile
            label="Correção de injeção"
            value={
              connected && telemetry.injectionCorrection !== undefined
                ? telemetry.injectionCorrection.toFixed(2)
                : '--'
            }
            unit="ms"
            hint="ajuste do módulo"
          />
          <StatTile
            label="TPS bruto"
            value={
              connected && telemetry.rawTps !== undefined
                ? telemetry.rawTps.toFixed(2)
                : '--'
            }
            unit="V"
            hint="tensão do sensor"
          />
        </View>
      </Card>

      <SectionLabel label="Sistema" />

      <GearShiftCard
        rpm={telemetry.rpm}
        shiftRpm={settings.gearShiftRpm}
        connected={connected}
        onAdjust={() => navigation.navigate('Main', { screen: 'Config' })}
      />

      <BatteryWidget
        voltage={telemetry.battery}
        connected={connected}
        onOpenMaintenance={() => navigation.navigate('Maintenance')}
      />

      <Card title="Mapa ativo" subtitle={activeMap?.name ?? 'Nenhum mapa ativo'}>
        <Text style={screenStyles.muted}>
          {activeMap
            ? `${activeMap.rpmBands.length} faixas de RPM · ${activeMap.loadBands.length} cargas`
            : 'Selecione um mapa na aba Mapas.'}
        </Text>
        <Button
          label="Gerenciar mapas"
          variant="secondary"
          onPress={() => navigation.navigate('Main', { screen: 'Maps' })}
        />
      </Card>

      <SectionLabel label="Acessos" />

      <Card
        title="Permissões"
        subtitle="Acessos necessários para o app funcionar por completo.">
        {permissions.map(permission => (
          <PermissionCard key={permission.id} permission={permission} />
        ))}
      </Card>

      <View style={screenStyles.row}>
        <Button
          label="Histórico"
          variant="ghost"
          onPress={() => navigation.navigate('History')}
          style={{ flex: 1 }}
        />
        <Button
          label="Manutenção"
          variant="ghost"
          onPress={() => navigation.navigate('Maintenance')}
          style={{ flex: 1 }}
        />
      </View>

      <Card
        title="Funções de pilotagem"
        subtitle="Saúde do motor, marcha estimada e cronômetro de arrancada. Leitura do app, sem enviar comandos ao módulo.">
        <Button
          label="Abrir Pilotagem"
          variant="secondary"
          onPress={() => navigation.navigate('RideTools')}
        />
      </Card>

      <ModulePasswordModal
        visible={moduleAuthRequired}
        loading={authenticatingModule}
        error={error}
        onCancel={dismissModuleAuth}
        onSubmit={submitModulePassword}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroTextWrap: {
    flex: 1,
    gap: 2,
  },
  heroKicker: {
    ...typography.overline,
    fontSize: 9,
    letterSpacing: 2.2,
    color: colors.primary,
  },
  gaugeWrap: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  metricsPanel: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionLabel: {
    ...typography.overline,
    fontSize: 9,
    letterSpacing: 2,
  },
  sectionRule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderStrong,
  },
});
