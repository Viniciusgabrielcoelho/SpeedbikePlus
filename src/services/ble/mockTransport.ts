import type { DeviceInfo, Telemetry } from '../../types';
import type {
  ConnectionListener,
  ModuleMapRead,
  SpeedbikeBleService,
  SpeedbikeCommand,
  SpeedbikeResponse,
  TelemetryListener,
} from './SpeedbikeBleService';
import type {
  ButtonConfig,
  MapKind,
  ModuleConfig,
  ModuleInformation,
} from './protocol';

const MOCK_DEVICE_ID = 'mock-speedbike-01';

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Simulador do módulo Speedbike.
 * Emite telemetria periódica (RPM, velocidade, temperatura e bateria) e
 * responde aos comandos com um pequeno delay, sem precisar de hardware.
 */
export class MockSpeedbikeTransport implements SpeedbikeBleService {
  readonly transportName = 'Simulador';

  private connected = false;
  private device: DeviceInfo | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private startedAt = Date.now();
  private mockConfig: ModuleConfig = {
    rpmLimited: false,
    rpmLimit: 10000,
    shiftLightEnabled: false,
    shiftLightRpm: 4000,
    popsEnabled: true,
    twoStepEnabled: false,
    twoStepIgnitionCut: 3,
    twoStepFuelCut: 9,
    twoStepShotInterval: 3,
    twoStepRpm: 8300,
  };
  private readonly telemetryListeners = new Set<TelemetryListener>();
  private readonly connectionListeners = new Set<ConnectionListener>();

  async scan(timeoutMs = 800): Promise<DeviceInfo[]> {
    await delay(Math.min(timeoutMs, 500));
    return [
      {
        id: MOCK_DEVICE_ID,
        name: 'Speedbike+ (simulador)',
        rssi: -42,
        firmwareVersion: '0.0.1-mock',
        connected: this.connected,
      },
    ];
  }

  async connect(deviceId: string): Promise<DeviceInfo> {
    await delay(400);
    this.connected = true;
    this.device = {
      id: deviceId || MOCK_DEVICE_ID,
      name: 'Speedbike+ (simulador)',
      rssi: -42,
      firmwareVersion: '0.0.1-mock',
      connected: true,
    };
    this.emitConnection(true, this.device);
    this.startTelemetry();
    return this.device;
  }

  async disconnect(): Promise<void> {
    await delay(150);
    this.stopTelemetry();
    this.connected = false;
    this.device = null;
    this.emitConnection(false, null);
  }

  async sendCommand(command: SpeedbikeCommand): Promise<SpeedbikeResponse> {
    if (!this.connected) {
      throw new Error('Nenhum módulo conectado.');
    }
    await delay(120 + Math.round(Math.random() * 180));

    switch (command.type) {
      case 'ping':
        return { ok: true, message: 'Módulo respondeu: pong (simulação).' };
      case 'read':
        return {
          ok: true,
          message: `Leitura de "${command.key ?? 'telemetria'}" concluída (simulação).`,
          data: [4200, 62, 81, 139],
        };
      case 'write':
        return {
          ok: true,
          message: `"${command.key ?? 'parâmetro'}" gravado como ${
            command.value ?? '-'
          } (simulação).`,
        };
      case 'reset':
        return { ok: true, message: 'Módulo reiniciado (simulação).' };
      case 'raw':
        return {
          ok: true,
          message: `Pacote bruto de ${command.raw?.length ?? 0} byte(s) recebido (simulação).`,
        };
      default:
        return { ok: false, message: 'Comando desconhecido.' };
    }
  }

  onTelemetry(listener: TelemetryListener): () => void {
    this.telemetryListeners.add(listener);
    return () => this.telemetryListeners.delete(listener);
  }

  onConnectionChange(listener: ConnectionListener): () => void {
    this.connectionListeners.add(listener);
    return () => this.connectionListeners.delete(listener);
  }

  isConnected(): boolean {
    return this.connected;
  }

  hasRecentTelemetry(): boolean {
    return this.connected;
  }

  async getModuleInfo(): Promise<ModuleInformation | null> {
    this.ensureConnected();
    await delay(80);
    return {
      model: 'SB12',
      software: '1.2.3.4',
      hardware: '1.0.1',
      batch: '0123456789',
      serial: 'TS012901250046',
      environment: 0,
    };
  }

  async readModuleConfig(): Promise<ModuleConfig | null> {
    this.ensureConnected();
    await delay(80);
    return { ...this.mockConfig };
  }

  async writeModuleConfig(config: ModuleConfig): Promise<boolean> {
    this.ensureConnected();
    await delay(120);
    this.mockConfig = { ...config };
    return true;
  }

  async readMap(kind: MapKind, index: number): Promise<ModuleMapRead | null> {
    this.ensureConnected();
    await delay(120);
    return {
      kind,
      index,
      typeMap: kind === 'ignition' ? 1 : 0,
      currentMap: 1,
      dataRpm: Array.from({ length: 30 }, (_, cell) => 20 + ((cell * 3) % 40)),
      currentFuel: 120,
      fuel: 118,
      rpm: 9000,
      sonda: 60,
    };
  }

  async writeMap(
    _kind: MapKind,
    _currentMap: number,
    _values: number[],
  ): Promise<boolean> {
    this.ensureConnected();
    await delay(200);
    return true;
  }

  async authenticate(password: string): Promise<boolean> {
    this.ensureConnected();
    await delay(100);
    return /^\d{4,6}$/.test(password);
  }

  async checkPasswordRequired(): Promise<boolean> {
    this.ensureConnected();
    await delay(60);
    return false;
  }

  async switchMap(_mapIndex: number): Promise<boolean> {
    this.ensureConnected();
    await delay(100);
    return true;
  }

  async readButtonConfig(): Promise<ButtonConfig | null> {
    this.ensureConnected();
    await delay(80);
    return {
      brightness: 50,
      functionIndex: 0,
      enabledMaps: { original: true, map1: true, map2: false },
      functionMap: 1,
    };
  }

  async resetModule(): Promise<boolean> {
    this.ensureConnected();
    await delay(150);
    return true;
  }

  private ensureConnected(): void {
    if (!this.connected) {
      throw new Error('Nenhum módulo conectado.');
    }
  }

  private startTelemetry(): void {
    this.stopTelemetry();
    this.startedAt = Date.now();

    this.timer = setInterval(() => {
      const elapsed = (Date.now() - this.startedAt) / 1000;
      const rpm = Math.max(
        900,
        Math.round(4200 + Math.sin(elapsed / 3) * 1800 + Math.random() * 120),
      );
      const telemetry: Telemetry = {
        rpm,
        speed: Math.round((rpm / 12000) * 180),
        temperature: Math.round(78 + Math.sin(elapsed / 10) * 6),
        battery: Number((13.9 + Math.sin(elapsed / 7) * 0.3).toFixed(1)),
        timestamp: Date.now(),
      };
      this.telemetryListeners.forEach(listener => listener(telemetry));
    }, 1000);
  }

  private stopTelemetry(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private emitConnection(connected: boolean, device: DeviceInfo | null): void {
    this.connectionListeners.forEach(listener => listener(connected, device));
  }
}
