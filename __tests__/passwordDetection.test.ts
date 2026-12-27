import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useBleSession } from '../src/features/dashboard/useBleSession';
import { bleService } from '../src/services/ble';
import { useDeviceStore } from '../src/store/useDeviceStore';
import { useSettingsStore } from '../src/store/useSettingsStore';

jest.mock('../src/services/secureStorage', () => ({
  MIN_PBKDF2_ITERATIONS: 100_000,
  SECURE_KEYS: { MODULE_PASSWORD: 'module_password', PIN_SALT: 'pin_salt' },
  secureStorage: {
    generateSaltSync: jest.fn(() => 'salt-test'),
    pbkdf2HashSync: jest.fn((pin: string, salt: string) => `kdf-${salt}-${pin}`),
    setSecret: jest.fn(async () => true),
    getSecret: jest.fn(async () => null),
    deleteSecret: jest.fn(async () => true),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('../src/services/ble', () => ({
  bleService: {
    transportName: 'Mock BLE',
    scan: jest.fn(),
    connect: jest.fn(),
    disconnect: jest.fn(),
    sendCommand: jest.fn(),
    onTelemetry: jest.fn(() => jest.fn()),
    onConnectionChange: jest.fn(() => jest.fn()),
    isConnected: jest.fn(() => false),
    hasRecentTelemetry: jest.fn(() => false),
    clearRecentTelemetry: jest.fn(),
    getModuleInfo: jest.fn(),
    readModuleConfig: jest.fn(),
    writeModuleConfig: jest.fn(),
    readMap: jest.fn(),
    writeMap: jest.fn(),
    authenticate: jest.fn(),
    checkPasswordRequired: jest.fn(),
    switchMap: jest.fn(),
    readButtonConfig: jest.fn(),
    resetModule: jest.fn(),
  },
}));

const ble = bleService as jest.Mocked<typeof bleService>;

type ConnectionListener = Parameters<typeof ble.onConnectionChange>[0];
type TelemetryListener = Parameters<typeof ble.onTelemetry>[0];

const DEVICE = {
  id: 'SPEEDBIKE_TEST',
  name: 'SPEEDBIKE_290146',
  connected: true,
};

let connectionListener: ConnectionListener;
let telemetryListener: TelemetryListener;
let session: ReturnType<typeof useBleSession>;
let renderer: ReactTestRenderer;

function Harness() {
  session = useBleSession();
  return null;
}

function deviceInfo(id = DEVICE.id) {
  return { ...DEVICE, id };
}

function emitConnection(connected: boolean, info = deviceInfo()) {
  const listener =
    ble.onConnectionChange.mock.calls.at(-1)?.[0] ?? connectionListener;
  act(() => listener(connected, connected ? info : null));
}

function emitTelemetry() {
  const listener = ble.onTelemetry.mock.calls.at(-1)?.[0] ?? telemetryListener;
  act(() =>
    listener({
      rpm: 3000,
      speed: 45,
      temperature: 80,
      battery: 13.8,
      timestamp: Date.now(),
    }),
  );
}

async function connectModule(id = DEVICE.id) {
  const info = deviceInfo(id);
  ble.isConnected.mockReturnValue(true);
  await act(async () => {
    await session.connect(id);
  });
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  return info;
}

/** Simula o transporte real: evento de conexão dispara durante connect(). */
function setupConnectEvent() {
  ble.connect.mockImplementation(async (id: string) => {
    const info = deviceInfo(id);
    emitConnection(true, info);
    return info;
  });
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  const secure = jest.requireMock('../src/services/secureStorage').secureStorage;
  secure.setSecret.mockResolvedValue(true);
  secure.getSecret.mockResolvedValue(null);
  secure.deleteSecret.mockResolvedValue(true);
  ble.onTelemetry.mockImplementation(() => jest.fn());
  ble.onConnectionChange.mockImplementation(() => jest.fn());
  await useSettingsStore.getState().setModulePassword(null);
  useDeviceStore.getState().reset();

  ble.isConnected.mockReturnValue(false);
  ble.hasRecentTelemetry.mockReturnValue(false);
  ble.checkPasswordRequired.mockResolvedValue(false);
  ble.authenticate.mockResolvedValue(true);
  ble.disconnect.mockImplementation(async () => {
    ble.isConnected.mockReturnValue(false);
    emitConnection(false);
  });
  setupConnectEvent();

  await act(async () => {
    renderer = create(React.createElement(Harness));
  });
  connectionListener =
    ble.onConnectionChange.mock.calls.at(-1)?.[0] ?? (() => jest.fn());
  telemetryListener =
    ble.onTelemetry.mock.calls.at(-1)?.[0] ?? (() => jest.fn());
});

afterEach(async () => {
  await act(async () => {
    renderer.unmount();
  });
  jest.clearAllTimers();
});

afterAll(() => {
  jest.useRealTimers();
});

describe('useBleSession - detecção de exigência de senha', () => {
  it('telemetria atrasada não abre modal quando a resposta explícita é confiável', async () => {
    ble.checkPasswordRequired.mockResolvedValue(false);
    await connectModule();

    // Telemetria começa depois do antigo prazo de 3500 ms.
    await act(async () => {
      jest.advanceTimersByTime(4500);
    });
    emitTelemetry();
    expect(session.moduleAuthRequired).toBe(false);
    expect(ble.checkPasswordRequired).toHaveBeenCalledTimes(1);
  });

  it('fallback por silêncio tolera telemetria que chega atrasada', async () => {
    ble.checkPasswordRequired.mockRejectedValue(new Error('TIMEOUT'));
    await connectModule();

    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    ble.hasRecentTelemetry.mockReturnValue(true);
    emitTelemetry();
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(session.moduleAuthRequired).toBe(false);
  });

  it('reconexão rápida com telemetria residual não abre modal indevidamente', async () => {
    // Primeira conexão deixa timer de fallback pendente e telemetria recente.
    ble.checkPasswordRequired.mockRejectedValueOnce(new Error('TIMEOUT'));
    await connectModule('OLD_DEVICE');
    ble.hasRecentTelemetry.mockReturnValue(true);
    emitTelemetry();
    expect(jest.getTimerCount()).toBeGreaterThan(0);

    await act(async () => {
      await session.disconnect();
    });
    ble.hasRecentTelemetry.mockReturnValue(false);

    // Reconecta sem senha e sem telemetria imediata; timer antigo não pode disparar.
    ble.checkPasswordRequired.mockResolvedValue(false);
    await connectModule('NEW_DEVICE');
    expect(ble.clearRecentTelemetry).toHaveBeenCalledTimes(2);
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(session.moduleAuthRequired).toBe(false);
  });

  it('módulo com senha abre modal pela resposta explícita', async () => {
    ble.checkPasswordRequired.mockResolvedValue(true);
    await connectModule();
    expect(session.moduleAuthRequired).toBe(true);
  });

  it('módulo sem senha não abre modal mesmo sem telemetria', async () => {
    ble.checkPasswordRequired.mockResolvedValue(false);
    await connectModule();
    await act(async () => {
      jest.advanceTimersByTime(10000);
    });
    expect(session.moduleAuthRequired).toBe(false);
  });

  it('senha salva aceita não abre modal', async () => {
    await useSettingsStore.getState().setModulePassword('135790');
    ble.checkPasswordRequired
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    ble.authenticate.mockResolvedValue(true);

    await connectModule();
    expect(ble.authenticate).toHaveBeenCalledWith('135790');
    expect(session.moduleAuthRequired).toBe(false);
  });

  it('senha salva recusada mantém o modal aberto', async () => {
    await useSettingsStore.getState().setModulePassword('135790');
    ble.checkPasswordRequired.mockResolvedValue(true);
    ble.authenticate.mockResolvedValue(false);

    await connectModule();
    expect(session.moduleAuthRequired).toBe(true);
  });

  it('sem resposta explícita e sem telemetria usa fallback por silêncio', async () => {
    ble.checkPasswordRequired.mockRejectedValue(new Error('TIMEOUT'));
    await connectModule();
    expect(session.moduleAuthRequired).toBe(false);

    await act(async () => {
      jest.advanceTimersByTime(3500);
    });
    expect(session.moduleAuthRequired).toBe(true);
  });
});
