import React, { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button, Card, Screen, SliderRow } from '../components';
import { ButtonMappingCard } from '../features/config/ButtonMappingCard';
import { FirmwareUpdateCard } from '../features/config/FirmwareUpdateCard';
import { ModuleMaintenanceCard } from '../features/config/ModuleMaintenanceCard';
import { ModuleStatusCard } from '../features/config/ModuleStatusCard';
import { RpmSlider } from '../features/config/RpmSlider';
import { SettingSwitch } from '../features/config/SettingSwitch';
import { emergencyDisableTwoStep } from '../features/config/useModuleConfigSync';
import { formatRpm } from '../features/config/format';
import { SecuritySection } from '../features/security/SecuritySection';
import { useSettingsStore } from '../store/useSettingsStore';
import { colors, spacing, typography } from '../theme';
import { screenStyles } from './styles';

interface WarningBoxProps {
  children: string;
  tone?: 'warning' | 'danger';
}

function WarningBox({ children, tone = 'warning' }: WarningBoxProps) {
  const color = tone === 'danger' ? colors.danger : colors.warning;
  return (
    <View
      style={[
        styles.warningBox,
        {
          borderColor: color,
          backgroundColor:
            tone === 'danger' ? colors.dangerMuted : colors.warningMuted,
        },
      ]}>
      <MaterialCommunityIcons name="alert-outline" size={18} color={color} />
      <Text style={[styles.warningText, { color }]}>{children}</Text>
    </View>
  );
}

/** Cabeçalho de seção com índice de instrumento e filete até a borda. */
function SectionLabel({ index, title }: { index: string; title: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionIndex}>{index}</Text>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionRule} />
    </View>
  );
}

/** Nota técnica com marcador lateral, para não virar um bloco de texto. */
function Note({ children }: { children: ReactNode }) {
  return (
    <View style={styles.noteRow}>
      <View style={styles.noteTick} />
      <Text style={styles.note}>{children}</Text>
    </View>
  );
}

export function ConfigScreen() {
  const settings = useSettingsStore(state => state.settings);
  const updateSettings = useSettingsStore(state => state.updateSettings);
  const updateTwoStep = useSettingsStore(state => state.updateTwoStep);
  const rpmMaxEnabled = useSettingsStore(state => state.rpmMaxEnabled);
  const setRpmMaxEnabled = useSettingsStore(state => state.setRpmMaxEnabled);
  const setTwoStepEnabled = useSettingsStore(state => state.setTwoStepEnabled);
  const gearShiftAlertEnabled = useSettingsStore(
    state => state.gearShiftAlertEnabled,
  );
  const setGearShiftAlertEnabled = useSettingsStore(
    state => state.setGearShiftAlertEnabled,
  );
  const resetSettings = useSettingsStore(state => state.resetSettings);
  const popsEnabled = useSettingsStore(state => state.popsEnabled);
  const setPopsEnabled = useSettingsStore(state => state.setPopsEnabled);
  const twoStepExtras = useSettingsStore(state => state.twoStepExtras);
  const setTwoStepExtras = useSettingsStore(state => state.setTwoStepExtras);

  const conflict = rpmMaxEnabled && settings.twoStep.enabled;
  const [emergencyStatus, setEmergencyStatus] = useState<
    'idle' | 'sending' | 'ok' | 'error'
  >('idle');

  const handleEmergencyTwoStepOff = async () => {
    setEmergencyStatus('sending');
    const ok = await emergencyDisableTwoStep();
    setEmergencyStatus(ok ? 'ok' : 'error');
    setTimeout(() => setEmergencyStatus('idle'), 4000);
  };

  const handleRpmMaxChange = (value: number) => {
    updateSettings({
      rpmMax: value,
      gearShiftRpm: Math.min(settings.gearShiftRpm, value),
      twoStep: {
        ...settings.twoStep,
        rpm: Math.min(settings.twoStep.rpm, value),
      },
    });
  };

  return (
    <Screen scroll>
      <View style={styles.pageHeader}>
        <Text style={styles.overline}>Módulo SpeedBike+</Text>
        <Text style={screenStyles.title}>Configurações</Text>
        <View style={styles.headerRule}>
          <View style={styles.headerRuleAccent} />
        </View>
        <Text style={screenStyles.subtitle}>
          Ajustes do módulo SpeedBike+ salvos no aplicativo.
        </Text>
      </View>

      <SectionLabel index="01" title="Módulo" />
      <ModuleStatusCard />

      <SectionLabel index="02" title="Limites de motor" />
      <Card title="RPM máximo">
        <SettingSwitch
          label="Rpm máximo ativado"
          description="Limita a rotação do motor à faixa configurada."
          value={rpmMaxEnabled}
          onValueChange={setRpmMaxEnabled}
        />
        <View style={styles.controlBlock}>
          <RpmSlider
            label="Faixa de rotação máxima"
            value={settings.rpmMax}
            min={4000}
            max={16000}
            step={500}
            disabled={!rpmMaxEnabled}
            onValueChange={handleRpmMaxChange}
          />
        </View>
        <Note>
          Selecione a faixa de rotação máxima que sua moto vai chegar.
          Recomendamos que, para motos originais, você mantenha o limite próximo
          ao corte de fábrica (entre 11.000 e 13.000 RPM) para preservar a vida
          útil do motor. Para motores preparados, ajuste conforme a curva do
          projeto.
        </Note>
      </Card>

      <Card title="Two Step">
        <SettingSwitch
          label="Ativar Two Step"
          description="Corte de giro para largada."
          value={settings.twoStep.enabled}
          warning={conflict}
          onValueChange={setTwoStepEnabled}
        />
        <View style={styles.controlBlock}>
          <RpmSlider
            label="Faixa de RPM do Two Step"
            value={settings.twoStep.rpm}
            min={2000}
            max={settings.rpmMax}
            step={100}
            disabled={!settings.twoStep.enabled}
            helper={`Faixa limitada pelo RPM máximo (${formatRpm(
              settings.rpmMax,
            )} RPM).`}
            onValueChange={value => updateTwoStep({ rpm: value })}
          />
        </View>

        <View style={styles.groupHeader}>
          <Text style={styles.groupLabel}>Cortes</Text>
          <View style={styles.groupRule} />
        </View>
        <View style={styles.controlGroup}>
          <SliderRow
            label="Corte de ignição"
            value={twoStepExtras.ignitionCut}
            min={0}
            max={10}
            step={0.1}
            precision={1}
            disabled={!settings.twoStep.enabled}
            onValueChange={value => setTwoStepExtras({ ignitionCut: value })}
          />
          <SliderRow
            label="Corte de combustível"
            value={twoStepExtras.fuelCut}
            min={0}
            max={10}
            step={0.1}
            precision={1}
            disabled={!settings.twoStep.enabled}
            onValueChange={value => setTwoStepExtras({ fuelCut: value })}
          />
          <SliderRow
            label="Intervalo de tiro"
            value={twoStepExtras.shotInterval}
            min={0}
            max={10}
            step={0.1}
            precision={1}
            disabled={!settings.twoStep.enabled}
            onValueChange={value => setTwoStepExtras({ shotInterval: value })}
          />
        </View>

        {conflict ? (
          <View style={styles.conflictRow}>
            <View style={styles.conflictInfo}>
              <Badge label="Conflito ativo" tone="danger" />
              <Text style={styles.conflictText}>
                RPM máximo e Two Step não podem ficar ativos juntos.
              </Text>
            </View>
            <Button
              label="Desativar RPM máximo"
              variant="ghost"
              onPress={() => setRpmMaxEnabled(false)}
            />
          </View>
        ) : null}

        <Button
          label={
            emergencyStatus === 'sending'
              ? 'Desligando Two Step...'
              : emergencyStatus === 'ok'
                ? 'Two Step desligado no módulo'
                : emergencyStatus === 'error'
                  ? 'Módulo desconectado'
                  : 'Desligar Two Step agora (recuperação)'
          }
          variant="danger"
          disabled={emergencyStatus === 'sending'}
          onPress={() => void handleEmergencyTwoStepOff()}
        />

        <WarningBox>
          O Two Step não pode ser usado em conjunto com a função de Rpm.
        </WarningBox>

        <View style={styles.noteStack}>
          <Note>
            O Two Step será ativado na faixa de RPM que for configurado. Ao
            ativar essa função as demais funções serão desativadas.
          </Note>
          <Note>
            Recomendamos que você utilize o Two Step no outro mapa.
          </Note>
          <Note>
            Os tiros vão acontecer na desaceleração, sempre acima de 5000 RPM.
            Estouros no escapamento nessa faixa são normais; mantenha o
            escapamento em boas condições e evite usar o Two Step por longos
            períodos ou em locais fechados.
          </Note>
        </View>
      </Card>

      <SectionLabel index="03" title="Ignição e escapamento" />
      <Card title="Pops and Bangs">
        <SettingSwitch
          label="Ativar Pops"
          description="Estouros no escapamento ao soltar o acelerador."
          value={popsEnabled}
          onValueChange={setPopsEnabled}
        />
        <Note>
          Os estouros acontecem na desaceleração. Mantenha o escapamento em boas
          condições e evite uso prolongado em locais fechados.
        </Note>
      </Card>

      <Card title="Opções de ignição">
        <SettingSwitch
          label="Ignição invertida"
          description="Inverte a referência do ponto de ignição."
          value={settings.ignitionInverted}
          onValueChange={value => updateSettings({ ignitionInverted: value })}
        />
        <Note>
          Com a ignição invertida: acima de 0 atrasa o ponto e abaixo de 0
          adianta o ponto. Use apenas se o módulo foi instalado com a referência
          invertida.
        </Note>

        <View style={styles.controlDivider} />

        <SettingSwitch
          label="Desligar sonda"
          description="Desativa a leitura da sonda lambda."
          value={settings.lambdaOff}
          onValueChange={value => updateSettings({ lambdaOff: value })}
        />
        <Note>
          Sem a sonda, o módulo deixa de corrigir a mistura pela leitura de
          oxigênio. Use somente em ambiente controlado, com mapa ajustado e
          acompanhamento profissional.
        </Note>
      </Card>

      <Card title="Troca de marcha">
        <SettingSwitch
          label="Aviso de troca no painel"
          description="Indica no dashboard quando trocar de marcha."
          value={gearShiftAlertEnabled}
          onValueChange={setGearShiftAlertEnabled}
        />
        <View style={styles.controlBlock}>
          <RpmSlider
            label="RPM de aviso"
            value={settings.gearShiftRpm}
            min={3000}
            max={settings.rpmMax}
            step={100}
            disabled={!gearShiftAlertEnabled}
            helper="O painel pisca no RPM configurado para indicar a troca."
            onValueChange={value => updateSettings({ gearShiftRpm: value })}
          />
        </View>
      </Card>

      <SectionLabel index="04" title="Comandos e firmware" />
      <ButtonMappingCard />

      <FirmwareUpdateCard />

      <SectionLabel index="05" title="Manutenção" />
      <ModuleMaintenanceCard />

      <SectionLabel index="06" title="Segurança" />
      <SecuritySection />

      <View style={styles.resetBlock}>
        <Text style={styles.resetLabel}>Restaurar</Text>
        <Text style={styles.resetHint}>
          Volta todos os ajustes desta tela para os valores padrão.
        </Text>
        <Button
          label="Restaurar padrões"
          variant="ghost"
          onPress={resetSettings}
        />
      </View>

      <View style={styles.footer}>
        <View style={styles.footerRule} />
        <Text style={styles.footerOverline}>Ajustes locais</Text>
        <Text style={screenStyles.note}>
          Estes valores são salvos no aplicativo. O envio ao módulo depende do
          protocolo BLE, que ainda está em validação.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    gap: spacing.xs,
  },
  overline: {
    ...typography.overline,
    fontSize: 10,
    color: colors.primary,
  },
  headerRule: {
    height: 1,
    backgroundColor: colors.border,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  headerRuleAccent: {
    width: 56,
    height: 1,
    backgroundColor: colors.primary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sectionIndex: {
    ...typography.overline,
    fontSize: 10,
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: {
    ...typography.overline,
    fontSize: 10,
  },
  sectionRule: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  controlBlock: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  controlGroup: {
    gap: spacing.md,
  },
  controlDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  groupLabel: {
    ...typography.overline,
    fontSize: 10,
    color: colors.muted,
  },
  groupRule: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  noteStack: {
    gap: spacing.sm,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  noteTick: {
    width: 2,
    height: 12,
    marginTop: 2,
    borderRadius: 1,
    backgroundColor: colors.borderStrong,
  },
  note: {
    ...typography.caption,
    flex: 1,
    lineHeight: 16,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    borderWidth: 1,
    borderLeftWidth: 3,
    borderRadius: 12,
    padding: spacing.md,
  },
  warningText: {
    ...typography.caption,
    flex: 1,
    lineHeight: 16,
    fontWeight: '600',
  },
  conflictRow: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.dangerMuted,
  },
  conflictInfo: {
    gap: spacing.xs,
  },
  conflictText: {
    ...typography.caption,
    color: colors.danger,
    lineHeight: 16,
  },
  resetBlock: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  resetLabel: {
    ...typography.overline,
    fontSize: 10,
  },
  resetHint: {
    ...typography.caption,
    lineHeight: 16,
  },
  footer: {
    gap: spacing.xs,
  },
  footerRule: {
    height: 1,
    backgroundColor: colors.border,
    marginBottom: spacing.xs,
  },
  footerOverline: {
    ...typography.overline,
    fontSize: 9,
  },
});
