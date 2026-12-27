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

/** Fila única de escrita de TFAc, compartilhada pela sincronização e recuperação. */
let configWriteChain: Promise<void> = Promise.resolve();
/** Timer de debounce pendente, cancelado pela recuperação de emergência. */
let pendingSyncTimer: ReturnType<typeof setTimeout> | null = null;
/** Último estado confirmado do módulo. */
let lastModuleConfig: ModuleConfig = DEFAULT_MODULE_CONFIG;

function enqueueConfigWrite(task: () => Promise<void>): Promise<void> {
  const result = configWriteChain
    .catch(() => undefined)
    .then(task)
    .catch(() => undefined);
  configWriteChain = result;
  return result;
}

function mirrorModuleConfig(config: ModuleConfig): void {
  lastModuleConfig = config;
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
    twoStepExtras: {
      ignitionCut: config.twoStepIgnitionCut / 10,
      fuelCut: config.twoStepFuelCut / 10,
      shotInterval: config.twoStepShotInterval / 10,
    },
  }));
}

/**
 * Mantém as configurações do app sincronizadas com o módulo real:
 * - ao conectar, lê e espelha todos os campos de TFAc;
 * - quando o usuário muda algo, grava com debounce na fila única;
 * - recuperação de emergência cancela o debounce e passa na frente da fila.
 */
export function useModuleConfigSync(): void {
  const connected = useRef(bleService.isConnected());

  useEffect(() => {
    const syncFromModule = async () => {
      if (!bleService.isConnected()) {
        return;
      }
      connected.current = true;
      await enqueueConfigWrite(async () => {
        const config = await bleService.readModuleConfig();
        if (config) {
          mirrorModuleConfig(config);
        }
      });
    };

    void syncFromModule();

    const offConnection = bleService.onConnectionChange(async isConnected => {
      connected.current = isConnected;
      if (!isConnected) {
        if (pendingSyncTimer) {
          clearTimeout(pendingSyncTimer);
          pendingSyncTimer = null;
        }
        lastModuleConfig = DEFAULT_MODULE_CONFIG;
        return;
      }
      await syncFromModule();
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
      if (pendingSyncTimer) {
        clearTimeout(pendingSyncTimer);
      }
      pendingSyncTimer = setTimeout(() => {
        pendingSyncTimer = null;
        if (!connected.current || !bleService.isConnected()) {
          return;
        }
        const next: ModuleConfig = {
          ...lastModuleConfig,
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
        if (JSON.stringify(next) === JSON.stringify(lastModuleConfig)) {
          return;
        }
        void enqueueConfigWrite(async () => {
          if (!bleService.isConnected()) {
            return;
          }
          const ok = await bleService.writeModuleConfig(next);
          if (ok) {
            lastModuleConfig = next;
          }
        });
      }, 600);
    });

    return () => {
      offConnection();
      unsubscribe();
      if (pendingSyncTimer) {
        clearTimeout(pendingSyncTimer);
        pendingSyncTimer = null;
      }
    };
  }, []);
}

/**
 * Desliga o Two Step direto no módulo, cancelando o debounce pendente e
 * passando na frente da fila de escritas, para recuperar o motor caso o
 * corte de giro tenha ficado ativo (moto sem força).
 */
export async function emergencyDisableTwoStep(): Promise<boolean> {
  if (!bleService.isConnected()) {
    return false;
  }
  if (pendingSyncTimer) {
    clearTimeout(pendingSyncTimer);
    pendingSyncTimer = null;
  }
  let confirmed = false;
  await enqueueConfigWrite(async () => {
    if (!bleService.isConnected()) {
      return;
    }
    const current = await bleService.readModuleConfig();
    if (!current) {
      return;
    }
    const target: ModuleConfig = { ...current, twoStepEnabled: false };
    const ok = await bleService.writeModuleConfig(target);
    if (!ok) {
      return;
    }
    const readBack = await bleService.readModuleConfig();
    if (readBack && !readBack.twoStepEnabled) {
      confirmed = true;
      mirrorModuleConfig(readBack);
    }
  });
  return confirmed;
}
