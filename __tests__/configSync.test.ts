import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  emergencyDisableTwoStep,
  useModuleConfigSync,
} from '../src/features/config/useModuleConfigSync';
import { bleService } from '../src/services/ble';
import type { ModuleConfig } from '../src/services/ble';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { useSyncStatusStore } from '../src/store/useSyncStatusStore';

jest.mock('../src/services/ble', () => {
  const listeners = new Set<any>();
  return {
    __test: { listeners },
    bleService: {
      isConnected: jest.fn(),
      readModuleConfig: jest.fn(),
      writeModuleConfig: jest.fn(),
      onConnectionChange: jest.fn((listener: any) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }),
    },
  };
});

jest.mock('../src/store/useSettingsStore', () => {
  const listeners = new Set<any>();
  let state: any = null;
  return {
    __test: {
      listeners,
      reset: (nextState: any) => {
        state = nextState;
        listeners.clear();
      },
    },
    useSettingsStore: {
      setState: jest.fn((updater: any) => {
        const prev = state;
        const patch = typeof updater === 'function' ? updater(state) : updater;
        state = { ...state, ...patch };
        listeners.forEach(listener => listener(state, prev));
      }),
      getState: jest.fn(() => state),
      subscribe: jest.fn((listener: any) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }),
    },
  };
});

const ble = bleService as jest.Mocked<typeof bleService>;
const bleTest = (jest.requireMock('../src/services/ble') as any).__test;
const settingsTest = (jest.requireMock('../src/store/useSettingsStore') as any).__test;

const configWithTwoStep: ModuleConfig = {
  rpmLimited: false,
  rpmLimit: 12000,
  shiftLightEnabled: false,
  shiftLightRpm: 7500,
  popsEnabled: true,
  twoStepEnabled: true,
  twoStepIgnitionCut: 44,
  twoStepFuelCut: 0,
  twoStepShotInterval: 80,
  twoStepRpm: 8400,
};

const initialSettingsState = {
  rpmMaxEnabled: false,
  gearShiftAlertEnabled: false,
  popsEnabled: true,
  settings: {
    rpmMax: 12000,
    gearShiftRpm: 7500,
    twoStep: { enabled: true, rpm: 8400 },
  },
  twoStepExtras: { ignitionCut: 4.4, fuelCut: 0, shotInterval: 8 },
};

function Harness() {
  useModuleConfigSync();
  return null;
}

let renderer: TestRenderer.ReactTestRenderer | null = null;
let warnSpy: jest.SpyInstance;

const advance = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

const mount = async () => {
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(Harness));
  });
};

const unmount = async () => {
  if (renderer) {
    await act(async () => {
      renderer!.unmount();
    });
    renderer = null;
  }
};

const emitConnection = async (
  connected: boolean,
  device: { id: string; name: string } | null = null,
) => {
  await act(async () => {
    for (const listener of bleTest.listeners) {
      await listener(connected, device);
    }
  });
};

const changeSetting = async (patch?: (prev: any) => Record<string, any>) => {
  await act(async () => {
    useSettingsStore.setState((prev: any) => ({
      ...prev,
      ...(patch ? patch(prev) : { popsEnabled: !prev.popsEnabled }),
    }));
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  bleTest.listeners.clear();
  settingsTest.reset({
    ...initialSettingsState,
    settings: { ...initialSettingsState.settings, twoStep: { ...initialSettingsState.settings.twoStep } },
    twoStepExtras: { ...initialSettingsState.twoStepExtras },
  });
  useSyncStatusStore.setState({
    status: 'idle',
    lastError: null,
    lastSyncedAt: null,
  });
  ble.isConnected.mockReturnValue(true);
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(async () => {
  await unmount();
  jest.clearAllTimers();
  jest.useRealTimers();
  warnSpy.mockRestore();
});

describe('emergencyDisableTwoStep', () => {
  it('grava twoStepEnabled=false e confirma por releitura', async () => {
    ble.readModuleConfig
      .mockResolvedValueOnce(configWithTwoStep)
      .mockResolvedValueOnce({ ...configWithTwoStep, twoStepEnabled: false });
    ble.writeModuleConfig.mockResolvedValue(true);

    await expect(emergencyDisableTwoStep()).resolves.toBe(true);
    expect(ble.writeModuleConfig).toHaveBeenCalledWith({
      ...configWithTwoStep,
      twoStepEnabled: false,
    });
    expect(ble.readModuleConfig).toHaveBeenCalledTimes(2);
    expect(useSyncStatusStore.getState().status).toBe('synced');
    expect(useSyncStatusStore.getState().lastSyncedAt).not.toBeNull();
  });

  it('retorna false e registra erro quando a releitura ainda mostra Two Step ligado', async () => {
    ble.readModuleConfig.mockResolvedValue(configWithTwoStep);
    ble.writeModuleConfig.mockResolvedValue(true);

    await expect(emergencyDisableTwoStep()).resolves.toBe(false);
    expect(useSyncStatusStore.getState().status).toBe('error');
    expect(useSyncStatusStore.getState().lastError).toContain(
      'EMERGENCY_READBACK_FAILED',
    );
    expect(warnSpy).toHaveBeenCalled();
  });

  it('não tenta gravar quando o módulo está desconectado', async () => {
    ble.isConnected.mockReturnValue(false);
    await expect(emergencyDisableTwoStep()).resolves.toBe(false);
    expect(ble.writeModuleConfig).not.toHaveBeenCalled();
    expect(useSyncStatusStore.getState().status).toBe('error');
    expect(useSyncStatusStore.getState().lastError).toContain('DISCONNECTED');
  });

  it('passa na frente de escrita travada e descarta escritas não críticas pendentes', async () => {
    ble.readModuleConfig.mockImplementation(async () => configWithTwoStep);
    ble.writeModuleConfig
      .mockImplementationOnce(() => new Promise<boolean>(() => undefined))
      .mockImplementationOnce(async () => true);
    ble.readModuleConfig
      .mockResolvedValueOnce(configWithTwoStep)
      .mockResolvedValueOnce(configWithTwoStep)
      .mockResolvedValueOnce({ ...configWithTwoStep, twoStepEnabled: false });

    await mount();
    await changeSetting();
    await advance(600);
    expect(ble.writeModuleConfig).toHaveBeenCalledTimes(1);

    await changeSetting(prev => ({
      settings: { ...prev.settings, gearShiftRpm: 8000 },
    }));
    await advance(600);

    const emergency = emergencyDisableTwoStep();
    await advance(6000);
    await expect(emergency).resolves.toBe(true);

    expect(ble.writeModuleConfig).toHaveBeenCalledTimes(2);
    expect(ble.writeModuleConfig).toHaveBeenLastCalledWith({
      ...configWithTwoStep,
      twoStepEnabled: false,
    });
    expect(useSyncStatusStore.getState().status).toBe('synced');
  });

  it('timeout na emergência retorna false e mantém status error visível', async () => {
    ble.readModuleConfig.mockImplementation(() => new Promise(() => undefined));

    const emergency = emergencyDisableTwoStep();
    await advance(6000);
    await expect(emergency).resolves.toBe(false);

    expect(useSyncStatusStore.getState().status).toBe('error');
    expect(useSyncStatusStore.getState().lastError).toMatch(
      /EMERGENCY_TIMEOUT|EMERGENCY_READ_TIMEOUT/,
    );
    expect(ble.writeModuleConfig).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();

    await advance(10000);
    expect(useSyncStatusStore.getState().status).toBe('error');
  });
});

describe('sincronização de configuração', () => {
  it('leitura nula bloqueia escrita de config completa e marca error', async () => {
    ble.readModuleConfig.mockResolvedValue(null);

    await mount();
    await changeSetting();
    await advance(600);

    expect(ble.writeModuleConfig).not.toHaveBeenCalled();
    expect(useSyncStatusStore.getState().status).toBe('error');
    expect(useSyncStatusStore.getState().lastError).toContain('CONFIG_READ_NULL');
    expect(warnSpy).toHaveBeenCalled();
  });

  it('escrita recusada (NACK/false) bloqueia escrita seguinte e marca error', async () => {
    ble.readModuleConfig.mockResolvedValue(configWithTwoStep);
    ble.writeModuleConfig.mockResolvedValue(false);

    await mount();
    await changeSetting();
    await advance(600);

    expect(ble.writeModuleConfig).toHaveBeenCalledTimes(1);
    expect(useSyncStatusStore.getState().status).toBe('error');
    expect(useSyncStatusStore.getState().lastError).toContain(
      'CONFIG_WRITE_REJECTED',
    );

    await changeSetting();
    await advance(600);
    expect(ble.writeModuleConfig).toHaveBeenCalledTimes(1);
  });

  it('timeout na escrita bloqueia escrita seguinte e marca error', async () => {
    ble.readModuleConfig.mockResolvedValue(configWithTwoStep);
    ble.writeModuleConfig.mockImplementation(
      () => new Promise<boolean>(() => undefined),
    );

    await mount();
    await changeSetting();
    await advance(600 + 2500);

    expect(ble.writeModuleConfig).toHaveBeenCalledTimes(1);
    expect(useSyncStatusStore.getState().status).toBe('error');
    expect(useSyncStatusStore.getState().lastError).toContain(
      'CONFIG_WRITE_TIMEOUT',
    );

    await changeSetting();
    await advance(600);
    expect(ble.writeModuleConfig).toHaveBeenCalledTimes(1);
  });

  it('reconexão com leitura falha bloqueia escrita de config completa', async () => {
    ble.readModuleConfig
      .mockResolvedValueOnce(configWithTwoStep)
      .mockResolvedValueOnce(null);

    await mount();
    expect(useSyncStatusStore.getState().status).toBe('synced');

    await emitConnection(false, null);
    ble.isConnected.mockReturnValue(true);
    await emitConnection(true, { id: 'dev-reconnect', name: 'speedbike' });

    expect(useSyncStatusStore.getState().status).toBe('error');
    await changeSetting();
    await advance(600);
    expect(ble.writeModuleConfig).not.toHaveBeenCalled();
  });

  it('duas reconexões rápidas impedem que escrita antiga execute', async () => {
    ble.readModuleConfig.mockResolvedValue(configWithTwoStep);
    ble.writeModuleConfig.mockResolvedValue(true);

    await mount();
    await emitConnection(false, null);
    await emitConnection(true, { id: 'dev-A', name: 'speedbike-A' });
    await changeSetting();
    await emitConnection(false, null);
    await emitConnection(true, { id: 'dev-B', name: 'speedbike-B' });

    await advance(600 + 2500);
    expect(ble.writeModuleConfig).not.toHaveBeenCalled();
    expect(useSyncStatusStore.getState().status).toBe('synced');
  });
});
