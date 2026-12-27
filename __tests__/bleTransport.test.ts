import { bytesToBase64, base64ToBytes } from '../src/utils/base64';
import { BleSpeedbikeTransport } from '../src/services/ble/bleTransport';
import {
  buildMessage,
  FrameCommands,
  Operations,
} from '../src/services/ble/protocol';

const mockDevices: Record<string, any> = {};
const mockManagers: any[] = [];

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
    constructor() {
      mockManagers.push(this);
    }
  },
}));

function makeDevice(id: string, mtu: number, autoAck = true) {
  let notify: ((error: any, characteristic: any) => void) | null = null;
  const dev: any = {
    id,
    name: `SPEEDBIKE_${id}`,
    rssi: -50,
    mtu,
    __writes: [] as number[][],
    __autoAck: autoAck,
    __emit(bytes: number[]) {
      notify?.(null, { value: bytesToBase64(bytes) });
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
        dev.__writes.push(frame);
        if (dev.__autoAck && notify) {
          const command = frame[3];
          const payload =
            command === FrameCommands.information
              ? new Array(36).fill(0x30)
              : command === FrameCommands.generalSettings
                ? new Array(13).fill(0)
                : command === FrameCommands.maps
                  ? new Array(39).fill(0)
                  : new Array(6).fill(0);
          notify(null, {
            value: bytesToBase64(buildMessage(payload, Operations.ack, command)),
          });
        }
      },
    ),
  };
  mockDevices[id] = dev;
  return dev;
}

function ackFrame(command: number, payload: number[] = [1]): number[] {
  return buildMessage(payload, Operations.ack, command);
}

function nackFrame(command: number): number[] {
  return buildMessage([], Operations.nack, command);
}

const config = {
  rpmLimited: false,
  rpmLimit: 12000,
  shiftLightEnabled: false,
  shiftLightRpm: 7500,
  popsEnabled: true,
  twoStepEnabled: false,
  twoStepIgnitionCut: 0,
  twoStepFuelCut: 0,
  twoStepShotInterval: 0,
  twoStepRpm: 6000,
};

async function connectReady(
  transport: BleSpeedbikeTransport,
  id: string,
  mtu = 203,
  keepAutoAck = false,
) {
  const dev = makeDevice(id, mtu, true);
  await transport.connect(id);
  dev.__autoAck = keepAutoAck;
  return dev;
}

async function waitForWrites(dev: any, count: number) {
  for (let i = 0; i < 30 && dev.__writes.length < count; i += 1) {
    await new Promise<void>(resolve => setImmediate(resolve));
  }
}

describe('BleSpeedbikeTransport - sessão, MTU e contrato de erro', () => {
  beforeEach(() => {
    Object.keys(mockDevices).forEach(key => delete mockDevices[key]);
    mockManagers.length = 0;
    jest.clearAllMocks();
  });

  it('rejeita comando enfileirado quando a sessão muda (mesmo e outro dispositivo)', async () => {
    const transport = new BleSpeedbikeTransport({ requestTimeoutMs: 500 });
    const devA = await connectReady(transport, 'A');
    makeDevice('B', 203, true);

    const pendingResult = transport.writeModuleConfig(config).then(
      () => 'ok',
      (error: any) => error,
    );
    await waitForWrites(devA, 6);
    await transport.disconnect();
    await expect(pendingResult).resolves.toMatchObject({ code: 'STALE_SESSION' });

    // Reconecta no mesmo dispositivo: só os 5 frames do handshake, nada da fila antiga.
    const devA2 = await connectReady(transport, 'A');
    expect(devA.__writes.length).toBe(6); // 5 handshake + 1 enviada antes da desconexão
    expect(devA2.__writes.length).toBe(5);
    await transport.disconnect();

    const devB = await connectReady(transport, 'B');
    expect(devB.__writes.length).toBe(5);
  });

  it('usa o MTU concedido (23) e recusa frame de mapa antes de escrever', async () => {
    const transport = new BleSpeedbikeTransport({ requestTimeoutMs: 500 });
    const dev = await connectReady(transport, 'LOW', 23);
    const before = dev.__writes.length;
    await expect(
      transport.writeMap('injection', 1, new Array(45).fill(10)),
    ).rejects.toMatchObject({ code: 'MTU' });
    expect(dev.__writes.length).toBe(before);
  });

  it('aceita MTU intermediário (41) e máximo (203)', async () => {
    const transport = new BleSpeedbikeTransport({ requestTimeoutMs: 500 });
    const mid = await connectReady(transport, 'MID', 41, true);
    await expect(
      transport.writeMap('injection', 1, new Array(12).fill(10)),
    ).resolves.toBe(true);
    expect(mid.__writes.at(-1)!.length).toBeLessThanOrEqual(41 - 3);

    await transport.disconnect();
    const max = await connectReady(transport, 'MAX', 203, true);
    await expect(
      transport.writeMap('injection', 1, new Array(45).fill(10)),
    ).resolves.toBe(true);
    expect(max.__writes.at(-1)!.length).toBeLessThanOrEqual(203 - 3);
  });

  it('trata ACK, NACK, operação inesperada, timeout e resposta tardia', async () => {
    const transport = new BleSpeedbikeTransport({ requestTimeoutMs: 60 });
    const dev = await connectReady(transport, 'ACTIVE', 203, false);
    const writesBefore = dev.__writes.length;

    const nackOp = transport.writeModuleConfig(config);
    await waitForWrites(dev, writesBefore + 1);
    dev.__emit(nackFrame(FrameCommands.generalSettings));
    await expect(nackOp).rejects.toMatchObject({ code: 'NACK' });

    const unexpectedOp = transport.writeModuleConfig(config);
    await waitForWrites(dev, writesBefore + 2);
    dev.__emit(
      buildMessage([0], Operations.get, FrameCommands.generalSettings),
    );
    await expect(unexpectedOp).rejects.toMatchObject({ code: 'UNEXPECTED_OP' });

    const timedOut = transport.writeModuleConfig(config).then(
      () => 'ok',
      (error: any) => error,
    );
    await waitForWrites(dev, writesBefore + 3);
    await expect(timedOut).resolves.toMatchObject({ code: 'TIMEOUT' });
    dev.__emit(ackFrame(FrameCommands.generalSettings, [1])); // tardia

    const nextOp = transport.writeModuleConfig(config);
    await waitForWrites(dev, writesBefore + 4);
    dev.__emit(ackFrame(FrameCommands.generalSettings, [1]));
    await expect(nextOp).resolves.toBe(true);
    expect(dev.__writes.length).toBe(writesBefore + 4);
  });
});
