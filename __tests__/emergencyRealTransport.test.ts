import { base64ToBytes, bytesToBase64 } from '../src/utils/base64';
import {
  buildConfigPayload,
  buildMessage,
  FrameCommands,
  Operations,
  type ModuleConfig,
} from '../src/services/ble/protocol';

const mockDevices: Record<string, any> = {};

jest.mock('react-native', () => ({
  PermissionsAndroid: {
    PERMISSIONS: {
      BLUETOOTH_SCAN: 'android.permission.BLUETOOTH_SCAN',
      BLUETOOTH_CONNECT: 'android.permission.BLUETOOTH_CONNECT',
    },
    RESULTS: { GRANTED: 'granted' },
    requestMultiple: jest.fn(async () => ({
      'android.permission.BLUETOOTH_SCAN': 'granted',
      'android.permission.BLUETOOTH_CONNECT': 'granted',
    })),
  },
  Platform: { OS: 'android', Version: 31 },
}));

jest.mock('react-native-ble-plx', () => ({
  State: { PoweredOn: 'on' },
  BleManager: class {
    state = jest.fn(async () => 'on');
    startDeviceScan = jest.fn();
    stopDeviceScan = jest.fn();
    onDeviceDisconnected = jest.fn(() => ({ remove: jest.fn() }));
    connectToDevice = jest.fn(async (id: string) => mockDevices[id]);
    cancelDeviceConnection = jest.fn(async () => undefined);
  },
}));

jest.mock('../src/services/ble', () => {
  const { BleSpeedbikeTransport } = jest.requireActual(
    '../src/services/ble/bleTransport',
  );
  return {
    bleService: new BleSpeedbikeTransport({ requestTimeoutMs: 120 }),
  };
});

jest.mock('../src/store/useSettingsStore', () => {
  let state: any = {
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
  return {
    useSettingsStore: {
      getState: jest.fn(() => state),
      setState: jest.fn((updater: any) => {
        const patch = typeof updater === 'function' ? updater(state) : updater;
        state = { ...state, ...patch };
      }),
      subscribe: jest.fn(() => () => undefined),
    },
  };
});

import { bleService } from '../src/services/ble';
import { emergencyDisableTwoStep } from '../src/features/config/useModuleConfigSync';
import { useSyncStatusStore } from '../src/store/useSyncStatusStore';

const INITIAL_CONFIG: ModuleConfig = {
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

function makePeripheral(id: string) {
  let notify: ((error: any, characteristic: any) => void) | null = null;
  let currentConfig: ModuleConfig = { ...INITIAL_CONFIG };
  let dropResponses = false;
  let dropFirstPostConfig = false;
  const writes: number[][] = [];
  const dev: any = {
    id,
    name: `SPEEDBIKE_${id}`,
    rssi: -50,
    mtu: 203,
    writes,
    getConfig: () => currentConfig,
    setDropResponses: (value: boolean) => {
      dropResponses = value;
    },
    setDropFirstPostConfig: (value: boolean) => {
      dropFirstPostConfig = value;
    },
    discoverAllServicesAndCharacteristics: jest.fn(async () => dev),
    requestMTU: jest.fn(async () => dev),
    monitorCharacteristicForService: jest.fn(
      (_service: string, _char: string, cb: any) => {
        notify = cb;
        return { remove: jest.fn() };
      },
    ),
    writeCharacteristicWithResponseForService: jest.fn(
      async (_service: string, _char: string, base64: string) => {
        const frame = base64ToBytes(base64);
        writes.push(frame);
        const op = frame[2];
        const cmd = frame[3];
        if (!notify || dropResponses) {
          return;
        }
        if (op === Operations.post && cmd === FrameCommands.generalSettings) {
          if (dropFirstPostConfig) {
            dropFirstPostConfig = false;
            return;
          }
          currentConfig = {
            ...currentConfig,
            twoStepEnabled: frame[4 + 5] === 1,
          };
          notify(null, {
            value: bytesToBase64(buildMessage([1], Operations.ack, cmd)),
          });
          return;
        }
        const payload =
          cmd === FrameCommands.information
            ? new Array(36).fill(0x30)
            : cmd === FrameCommands.generalSettings
              ? buildConfigPayload(currentConfig)
              : cmd === FrameCommands.maps
                ? new Array(39).fill(0)
                : new Array(6).fill(0);
        notify(null, {
          value: bytesToBase64(buildMessage(payload, Operations.ack, cmd)),
        });
      },
    ),
  };
  mockDevices[id] = dev;
  return dev;
}

describe('emergencyDisableTwoStep com BleSpeedbikeTransport real', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    Object.keys(mockDevices).forEach(key => delete mockDevices[key]);
    useSyncStatusStore.setState({
      status: 'idle',
      lastError: null,
      lastSyncedAt: null,
    });
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await bleService.disconnect();
    warnSpy.mockRestore();
  });

  it('recupera e confirma twoStepEnabled=false após escrita travada e fila cheia', async () => {
    const dev = makePeripheral('REAL1');
    await bleService.connect('REAL1');
    dev.setDropFirstPostConfig(true);

    // 1) Escrita em voo trava (periférico nunca responde ACK).
    const stuckWrite = bleService.writeModuleConfig(INITIAL_CONFIG).then(
      () => 'ok',
      (err: any) => err,
    );
    // 2) Escrita não crítica enfileirada atrás da escrita travada.
    const queuedNormal = bleService
      .writeModuleConfig({ ...INITIAL_CONFIG, popsEnabled: false })
      .then(
        () => 'ok',
        (err: any) => err,
      );

    // Emergência descarta a fila não iniciada, aguarda o timeout do frame em voo
    // e envia leitura -> write(twoStepEnabled=false) -> releitura.
    const emergencyOk = await emergencyDisableTwoStep();

    await expect(stuckWrite).resolves.toMatchObject({ code: 'TIMEOUT' });
    await expect(queuedNormal).resolves.toMatchObject({ code: 'STALE_SESSION' });
    expect(emergencyOk).toBe(true);
    expect(dev.getConfig().twoStepEnabled).toBe(false);
    expect(useSyncStatusStore.getState().status).toBe('synced');
  });

  it('retorna false e marca error se o transporte continuar travado na emergência', async () => {
    const dev = makePeripheral('REAL2');
    await bleService.connect('REAL2');
    dev.setDropResponses(true);

    const emergencyOk = await emergencyDisableTwoStep();

    expect(emergencyOk).toBe(false);
    expect(useSyncStatusStore.getState().status).toBe('error');
    expect(useSyncStatusStore.getState().lastError).toMatch(/TIMEOUT/);
    expect(dev.getConfig().twoStepEnabled).toBe(true);
  });
});
