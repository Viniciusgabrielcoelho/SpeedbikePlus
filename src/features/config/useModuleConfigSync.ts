import { useEffect, useRef } from 'react';
import { bleService } from '../../services/ble';
import type { ModuleConfig } from '../../services/ble';
import { useSettingsStore } from '../../store/useSettingsStore';

const DEFAULT_MODULE_CONFIG: ModuleConfig = {
  rpmLimited: false,
  rpmLimit: 10000,
  shiftLightEnabled: false,
  shiftLightRpm: 9000,
  popsEnabled: true,
  twoStepEnabled: false,
  twoStepIgnitionCut: 0,
  twoStepFuelCut: 0,
  twoStepShotInterval: 0,
  twoStepRpm: 6000,
};

/**
 * Mantém as configurações do app sincronizadas com o módulo real:
 * - ao conectar, lê a configuração atual do módulo;
 * - quando o usuário muda algo (RPM máximo, shiftlight, Two Step, pops),
 *   grava a configuração mesclada no módulo (com debounce).
 *
 * Deve ser montado uma única vez, na raiz do app, para valer em qualquer tela
 * (a conexão pode acontecer antes de a aba Config ser aberta).
 * Todos os campos de TFAc são espelhados do módulo na conexão, inclusive
 * Two Step, limites e cortes, para o app nunca sobrescrever o estado real
 * do módulo com um estado local defasado.
 */
export function useModuleConfigSync(): void {
  const moduleConfig = useRef<ModuleConfig>(DEFAULT_MODULE_CONFIG);
  const connected = useRef(bleService.isConnected());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Gravações em série: uma escrita só começa após a anterior terminar,
    // evitando que respostas fora de ordem sobrescrevam configuração nova.
    let writeChain: Promise<void> = Promise.resolve();

    const syncFromModule = async () => {
      if (!bleService.isConnected()) {
        return;
      }
      connected.current = true;
      try {
        const config = await bleService.readModuleConfig();
        if (!config) {
          return;
        }
        moduleConfig.current = config;
        // O módulo é a fonte da verdade: o estado local precisa espelhar
        // TODOS os campos de TFAc, inclusive Two Step e limites de RPM.
        // Sem isso, mexer num slider pode reativar um Two Step que estava
        // ligado no módulo (ou desligar um que o usuário ativou pelo botão
        // físico), deixando o motor cortado em rotação baixa.
        useSettingsStore.setState(state => ({
          rpmMaxEnabled: config.rpmLimited,
          gearShiftAlertEnabled: config.shiftLightEnabled,
          popsEnabled: config.popsEnabled,
          settings: {
            ...state.settings,
            rpmMax: config.rpmLimit,
            gearShiftRpm: config.shiftLightRpm,
            twoStep: {
              enabled: config.twoStepEnabled,
              rpm: config.twoStepRpm,
            },
          },
          // Cortes do Two Step: o módulo guarda em décimos (40 = 4.0).
          twoStepExtras: {
            ignitionCut: config.twoStepIgnitionCut / 10,
            fuelCut: config.twoStepFuelCut / 10,
            shotInterval: config.twoStepShotInterval / 10,
          },
        }));
      } catch {
        // Módulo pode não responder à leitura; segue com o padrão.
      }
    };

    // Conexão pode já existir quando o app monta (ex.: reconexão rápida).
    void syncFromModule();

    const offConnection = bleService.onConnectionChange(async isConnected => {
      connected.current = isConnected;
      if (isConnected) {
        await syncFromModule();
      }
    });

    const unsubscribe = useSettingsStore.subscribe((state, prevState) => {
      if (!connected.current) {
        return;
      }
      const relevantChanged =
        state.settings.rpmMax !== prevState.settings.rpmMax ||
        state.settings.gearShiftRpm !== prevState.settings.gearShiftRpm ||
        state.settings.twoStep !== prevState.settings.twoStep ||
        state.rpmMaxEnabled !== prevState.rpmMaxEnabled ||
        state.gearShiftAlertEnabled !== prevState.gearShiftAlertEnabled ||
        state.popsEnabled !== prevState.popsEnabled ||
        state.twoStepExtras !== prevState.twoStepExtras;
      if (!relevantChanged) {
        return;
      }
      if (timer.current) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(() => {
        const next: ModuleConfig = {
          ...moduleConfig.current,
          rpmLimited: state.rpmMaxEnabled,
          rpmLimit: state.settings.rpmMax,
          shiftLightEnabled: state.gearShiftAlertEnabled,
          shiftLightRpm: state.settings.gearShiftRpm,
          popsEnabled: state.popsEnabled,
          twoStepEnabled: state.settings.twoStep.enabled,
          twoStepRpm: state.settings.twoStep.rpm,
          twoStepIgnitionCut: Math.round(state.twoStepExtras.ignitionCut * 10),
          twoStepFuelCut: Math.round(state.twoStepExtras.fuelCut * 10),
          twoStepShotInterval: Math.round(state.twoStepExtras.shotInterval * 10),
        };
        // Eco da leitura do módulo não deve gerar escrita de volta.
        if (JSON.stringify(next) === JSON.stringify(moduleConfig.current)) {
          return;
        }
        writeChain = writeChain.then(async () => {
          try {
            await bleService.writeModuleConfig(next);
            moduleConfig.current = next;
          } catch {
            // Sem conexão no momento da escrita: o valor fica salvo no app.
          }
        });
      }, 600);
    });

    return () => {
      offConnection();
      unsubscribe();
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, []);
}

/**
 * Desliga o Two Step direto no módulo, sem debounce, para recuperar o motor
 * caso o corte de giro tenha ficado ativo (moto sem força).
 */
export async function emergencyDisableTwoStep(): Promise<boolean> {
  if (!bleService.isConnected()) {
    return false;
  }
  const current = await bleService.readModuleConfig();
  if (!current) {
    return false;
  }
  const ok = await bleService.writeModuleConfig({
    ...current,
    twoStepEnabled: false,
  });
  if (ok) {
    useSettingsStore.setState(state => ({
      settings: {
        ...state.settings,
        twoStep: { ...state.settings.twoStep, enabled: false },
      },
    }));
  }
  return ok;
}
