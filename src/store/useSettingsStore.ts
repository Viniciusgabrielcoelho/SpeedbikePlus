import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { SECURE_KEYS, secureStorage } from '../services/secureStorage';
import type { ModuleSettings, TwoStepSettings } from '../types';

/** Funções que podem ser atribuídas aos botões físicos do módulo. */
export type ButtonFunction = 'none' | 'mapToggle' | 'twoStep' | 'pitLimiter';

export interface ButtonMapping {
  button1: ButtonFunction;
  button2: ButtonFunction;
}

/** Ajustes finos do Two Step gravados no módulo (em décimos: 4.0 → raw 40). */
export interface TwoStepExtras {
  ignitionCut: number;
  fuelCut: number;
  shotInterval: number;
}

export const defaultModuleSettings: ModuleSettings = {
  rpmMax: 12000,
  twoStep: { enabled: false, rpm: 6000 },
  ignitionInverted: false,
  lambdaOff: false,
  gearShiftRpm: 9000,
};

export const defaultButtonMapping: ButtonMapping = {
  button1: 'mapToggle',
  button2: 'twoStep',
};

/** Versão de firmware exibida pelo app nesta fase (simulação). */
export const DEFAULT_FIRMWARE_VERSION = '1.4.2';

interface SettingsState {
  settings: ModuleSettings;
  rpmMaxEnabled: boolean;
  gearShiftAlertEnabled: boolean;
  popsEnabled: boolean;
  /**
   * Senha do módulo em memória; persistida apenas no AndroidKeyStore,
   * nunca no AsyncStorage.
   */
  modulePassword: string | null;
  twoStepExtras: TwoStepExtras;
  buttonMapping: ButtonMapping;
  moduleFirmwareVersion: string;
  updateSettings: (patch: Partial<ModuleSettings>) => void;
  updateTwoStep: (patch: Partial<TwoStepSettings>) => void;
  setRpmMaxEnabled: (enabled: boolean) => void;
  setTwoStepEnabled: (enabled: boolean) => void;
  setGearShiftAlertEnabled: (enabled: boolean) => void;
  setPopsEnabled: (enabled: boolean) => void;
  loadModulePassword: () => Promise<string | null>;
  setModulePassword: (password: string | null) => Promise<void>;
  setTwoStepExtras: (patch: Partial<TwoStepExtras>) => void;
  setButtonFunction: (
    button: keyof ButtonMapping,
    fn: ButtonFunction,
  ) => void;
  setModuleFirmwareVersion: (version: string) => void;
  resetSettings: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      settings: defaultModuleSettings,
      rpmMaxEnabled: true,
      gearShiftAlertEnabled: true,
      popsEnabled: true,
      modulePassword: null,
      twoStepExtras: { ignitionCut: 4, fuelCut: 9, shotInterval: 3.2 },
      buttonMapping: defaultButtonMapping,
      moduleFirmwareVersion: DEFAULT_FIRMWARE_VERSION,

      updateSettings: patch =>
        set({ settings: { ...get().settings, ...patch } }),

      updateTwoStep: patch =>
        set({
          settings: {
            ...get().settings,
            twoStep: { ...get().settings.twoStep, ...patch },
          },
        }),

      /**
       * RPM máximo e Two Step são mutuamente exclusivos: ao ativar um,
       * o outro é desligado (o módulo não aceita as duas funções juntas).
       */
      setRpmMaxEnabled: enabled =>
        set(state => ({
          rpmMaxEnabled: enabled,
          settings: enabled
            ? {
                ...state.settings,
                twoStep: { ...state.settings.twoStep, enabled: false },
              }
            : state.settings,
        })),

      setTwoStepEnabled: enabled =>
        set(state => ({
          rpmMaxEnabled: enabled ? false : state.rpmMaxEnabled,
          settings: {
            ...state.settings,
            twoStep: { ...state.settings.twoStep, enabled },
          },
        })),

      setGearShiftAlertEnabled: enabled =>
        set({ gearShiftAlertEnabled: enabled }),

      setPopsEnabled: enabled => set({ popsEnabled: enabled }),

      loadModulePassword: async () => {
        try {
          const saved = await secureStorage.getSecret(SECURE_KEYS.MODULE_PASSWORD);
          if (saved !== null) {
            set({ modulePassword: saved });
            return saved;
          }
          // Migra senha legada gravada em texto puro no AsyncStorage (speedbike.settings)
          // para o AndroidKeyStore e remove o campo antigo imediatamente.
          const raw = await AsyncStorage.getItem('speedbike.settings');
          if (raw) {
            const parsed = JSON.parse(raw) as {
              state?: Record<string, unknown>;
            };
            const legacy = parsed?.state?.modulePassword;
            if (typeof legacy === 'string' && legacy.length > 0) {
              const migrated = await secureStorage.setSecret(
                SECURE_KEYS.MODULE_PASSWORD,
                legacy,
              );
              if (migrated) {
                delete parsed.state!.modulePassword;
                await AsyncStorage.setItem(
                  'speedbike.settings',
                  JSON.stringify(parsed),
                );
                set({ modulePassword: legacy });
                return legacy;
              }
            }
          }
          set({ modulePassword: null });
          return null;
        } catch {
          set({ modulePassword: null });
          return null;
        }
      },

      setModulePassword: async password => {
        if (password) {
          const ok = await secureStorage.setSecret(
            SECURE_KEYS.MODULE_PASSWORD,
            password,
          );
          if (!ok) {
            throw new Error('Falha ao salvar a senha do módulo.');
          }
          set({ modulePassword: password });
          return;
        }
        await secureStorage.deleteSecret(SECURE_KEYS.MODULE_PASSWORD);
        set({ modulePassword: null });
      },

      setTwoStepExtras: patch =>
        set(state => ({
          twoStepExtras: { ...state.twoStepExtras, ...patch },
        })),

      setButtonFunction: (button, fn) =>
        set(state => ({
          buttonMapping: { ...state.buttonMapping, [button]: fn },
        })),

      setModuleFirmwareVersion: version =>
        set({ moduleFirmwareVersion: version }),

      resetSettings: () => {
        void secureStorage.deleteSecret(SECURE_KEYS.MODULE_PASSWORD).catch(() => undefined);
        set({
          settings: defaultModuleSettings,
          rpmMaxEnabled: true,
          gearShiftAlertEnabled: true,
          popsEnabled: true,
          modulePassword: null,
          twoStepExtras: { ignitionCut: 4, fuelCut: 9, shotInterval: 3.2 },
          buttonMapping: defaultButtonMapping,
          moduleFirmwareVersion: DEFAULT_FIRMWARE_VERSION,
        });
      },
    }),
    {
      name: 'speedbike.settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: state => ({
        settings: state.settings,
        rpmMaxEnabled: state.rpmMaxEnabled,
        gearShiftAlertEnabled: state.gearShiftAlertEnabled,
        popsEnabled: state.popsEnabled,
        twoStepExtras: state.twoStepExtras,
        buttonMapping: state.buttonMapping,
        moduleFirmwareVersion: state.moduleFirmwareVersion,
      }),
    },
  ),
);
