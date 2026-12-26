import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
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
   * Senha do módulo guardada para reconectar sem digitar de novo.
   * Fica em AsyncStorage local (mesmo comportamento do app oficial).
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
  setModulePassword: (password: string | null) => void;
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

      setModulePassword: password => set({ modulePassword: password }),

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

      resetSettings: () =>
        set({
          settings: defaultModuleSettings,
          rpmMaxEnabled: true,
          gearShiftAlertEnabled: true,
          popsEnabled: true,
          modulePassword: null,
          twoStepExtras: { ignitionCut: 4, fuelCut: 9, shotInterval: 3.2 },
          buttonMapping: defaultButtonMapping,
          moduleFirmwareVersion: DEFAULT_FIRMWARE_VERSION,
        }),
    }),
    {
      name: 'speedbike.settings',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
