import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DeviceInfo, Telemetry } from '../types';

export const emptyTelemetry: Telemetry = {
  rpm: 0,
  speed: 0,
  temperature: 0,
  battery: 0,
  timestamp: 0,
};

interface DeviceState {
  /** Módulo conectado neste momento (volátil, não persiste). */
  device: DeviceInfo | null;
  /** Último módulo conectado; mantido entre sessões para o painel. */
  lastDevice: DeviceInfo | null;
  /** ISO da última conexão bem-sucedida. */
  lastConnectedAt: string | null;
  devices: DeviceInfo[];
  telemetry: Telemetry;
  isScanning: boolean;
  error: string | null;
  setDevices: (devices: DeviceInfo[]) => void;
  setScanning: (isScanning: boolean) => void;
  setConnectedDevice: (device: DeviceInfo | null) => void;
  setTelemetry: (telemetry: Telemetry) => void;
  resetTelemetry: () => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

interface PersistedDeviceState {
  lastDevice: DeviceInfo | null;
  lastConnectedAt: string | null;
}

export const useDeviceStore = create<DeviceState>()(
  persist(
    set => ({
      device: null,
      lastDevice: null,
      lastConnectedAt: null,
      devices: [],
      telemetry: emptyTelemetry,
      isScanning: false,
      error: null,

      setDevices: devices => set({ devices }),
      setScanning: isScanning => set({ isScanning }),
      setConnectedDevice: device => {
        if (device) {
          set({
            device,
            lastDevice: device,
            lastConnectedAt: new Date().toISOString(),
          });
        } else {
          set({ device: null });
        }
      },
      setTelemetry: telemetry => set({ telemetry }),
      resetTelemetry: () => set({ telemetry: emptyTelemetry }),
      setError: error => set({ error }),
      reset: () =>
        set({
          device: null,
          lastDevice: null,
          lastConnectedAt: null,
          devices: [],
          telemetry: emptyTelemetry,
          isScanning: false,
          error: null,
        }),
    }),
    {
      name: 'speedbike.device',
      storage: createJSONStorage(() => AsyncStorage),
      version: 2,
      // Telemetria e conexão ativa são voláteis; só o último módulo importa.
      partialize: state => ({
        lastDevice: state.lastDevice,
        lastConnectedAt: state.lastConnectedAt,
      }),
      // Migra o formato antigo ({ device }) para { lastDevice, lastConnectedAt }.
      migrate: persistedState => {
        const previous = (persistedState ?? {}) as Partial<PersistedDeviceState> & {
          device?: DeviceInfo | null;
        };
        return {
          lastDevice: previous.lastDevice ?? previous.device ?? null,
          lastConnectedAt: previous.lastConnectedAt ?? null,
        };
      },
    },
  ),
);
