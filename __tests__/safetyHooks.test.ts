import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useSafetyAlerts } from '../src/features/dashboard/useSafetyAlerts';
import { useTwoStepCutLog } from '../src/features/dashboard/useTwoStepCutLog';
import { useAlertsStore } from '../src/store/useAlertsStore';
import { useHistoryStore } from '../src/store/useHistoryStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import type { Telemetry } from '../src/types';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('../src/services/secureStorage', () => ({
  MIN_PBKDF2_ITERATIONS: 100_000,
  SECURE_KEYS: { MODULE_PASSWORD: 'module_password', PIN_SALT: 'pin_salt' },
  secureStorage: {
    generateSaltSync: jest.fn(() => 'salt'),
    pbkdf2HashSync: jest.fn(() => 'hash'),
    setSecret: jest.fn(async () => true),
    getSecret: jest.fn(async () => null),
    deleteSecret: jest.fn(async () => true),
  },
}));

jest.mock('../src/services/ble', () => {
  const telemetryListeners = new Set<any>();
  const connectionListeners = new Set<any>();
  return {
    __test: { telemetryListeners, connectionListeners },
    bleService: {
      onTelemetry: jest.fn((listener: any) => {
        telemetryListeners.add(listener);
        return () => telemetryListeners.delete(listener);
      }),
      onConnectionChange: jest.fn((listener: any) => {
        connectionListeners.add(listener);
        return () => connectionListeners.delete(listener);
      }),
    },
  };
});

const bleTest = (jest.requireMock('../src/services/ble') as any).__test;

function emitTelemetry(overrides: Partial<Telemetry>) {
  const sample: Telemetry = {
    rpm: 3000,
    speed: 0,
    temperature: 80,
    battery: 13.8,
    timestamp: Date.now(),
    ...overrides,
  };
  act(() => {
    bleTest.telemetryListeners.forEach((listener: (s: Telemetry) => void) =>
      listener(sample),
    );
  });
}

function emitConnection(connected: boolean) {
  act(() => {
    bleTest.connectionListeners.forEach((listener: (c: boolean, d: any) => void) =>
      listener(connected, connected ? { id: 'dev-1', name: 'SPEEDBIKE' } : null),
    );
  });
}

function AlertsHarness() {
  useSafetyAlerts();
  return null;
}

function TwoStepLogHarness() {
  useTwoStepCutLog();
  return null;
}

describe('useSafetyAlerts', () => {
  let renderer: ReactTestRenderer;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-27T12:00:00Z'));
    bleTest.telemetryListeners.clear();
    bleTest.connectionListeners.clear();
    useAlertsStore.setState({ active: null });
    useHistoryStore.setState({ entries: [] });
    act(() => {
      renderer = create(React.createElement(AlertsHarness));
    });
  });

  afterEach(() => {
    act(() => {
      renderer.unmount();
    });
    jest.useRealTimers();
  });

  it('escala warning -> danger imediatamente mesmo dentro do cooldown de 60 s', () => {
    emitTelemetry({ temperature: 96 });
    expect(useAlertsStore.getState().active).toMatchObject({
      kind: 'temperature',
      severity: 'warning',
    });
    expect(useHistoryStore.getState().entries).toHaveLength(1);

    // 5 segundos depois (dentro do cooldown de 60 s), temperatura atinge danger.
    jest.advanceTimersByTime(5_000);
    emitTelemetry({ temperature: 108 });
    expect(useAlertsStore.getState().active).toMatchObject({
      kind: 'temperature',
      severity: 'danger',
    });
    expect(useHistoryStore.getState().entries).toHaveLength(2);
    expect(useHistoryStore.getState().entries[0].title).toContain(
      'Superaquecimento',
    );
  });

  it('prioriza danger sobre warning quando temperatura e bateria disparam', () => {
    emitTelemetry({ temperature: 108, battery: 11.5 });
    // Bateria exige leitura sustentada para nao alertar na queda da partida.
    for (let i = 0; i < 8; i += 1) {
      jest.advanceTimersByTime(500);
      emitTelemetry({ temperature: 108, battery: 11.5 });
    }
    expect(useAlertsStore.getState().active).toMatchObject({
      kind: 'temperature',
      severity: 'danger',
    });
    expect(useHistoryStore.getState().entries).toHaveLength(2);
  });

  it('reseta o cooldown ao reconectar para não suprimir alerta real', () => {
    emitTelemetry({ temperature: 96 });
    expect(useHistoryStore.getState().entries).toHaveLength(1);

    jest.advanceTimersByTime(5_000);
    emitConnection(false);
    emitConnection(true);
    emitTelemetry({ temperature: 96 });
    expect(useHistoryStore.getState().entries).toHaveLength(2);
  });
});

describe('useTwoStepCutLog', () => {
  let renderer: ReactTestRenderer;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-27T12:00:00Z'));
    bleTest.telemetryListeners.clear();
    bleTest.connectionListeners.clear();
    useHistoryStore.setState({ entries: [] });
    useSettingsStore.setState(state => ({
      ...state,
      settings: {
        ...state.settings,
        twoStep: { enabled: true, rpm: 6000 },
      },
    }));
    act(() => {
      renderer = create(React.createElement(TwoStepLogHarness));
    });
  });

  afterEach(() => {
    act(() => {
      renderer.unmount();
    });
    jest.useRealTimers();
  });

  it('omite sentinelas 0 °C e 0.0 V e usa título Faixa de corte (Two Step)', () => {
    emitTelemetry({ rpm: 5980, temperature: 0, battery: 0 });
    const entry = useHistoryStore.getState().entries[0];
    expect(entry.title).toBe('Faixa de corte (Two Step)');
    expect(entry.description).not.toContain('°C');
    expect(entry.description).not.toContain('V');
  });

  it('reseta cooldown na reconexão', () => {
    emitTelemetry({ rpm: 6000, temperature: 85, battery: 13.5 });
    expect(useHistoryStore.getState().entries).toHaveLength(1);

    jest.advanceTimersByTime(1000);
    emitConnection(false);
    emitConnection(true);
    emitTelemetry({ rpm: 6000, temperature: 85, battery: 13.5 });
    expect(useHistoryStore.getState().entries).toHaveLength(2);
  });
});
